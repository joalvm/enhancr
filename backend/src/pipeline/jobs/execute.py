"""Runs one plan from engines to file — what a job does, in order.

1. engines — compile missing TensorRT engines or pick OpenVINO fallback.
2. render  — the chain leg by leg, one model on the card at a time: VSPipe evaluates each
   leg and ffmpeg encodes it over a pipe, to a saved pass or to the file.
3. mux     — copy source audio, subtitles and chapters back onto the video.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .. import runtime
from ..encode.mux import MUXER, mux_plan
from ..errors import PIPELINE_FAILED, BackendError
from ..protocol import Channel, Log, Stage
from ..render.legs import Leg, split
from ..system import probe
from .prepare import prepare_engines, raise_if_cancelled
from .stream import RenderContext, render_stream

if TYPE_CHECKING:
    import threading

NAME_SUFFIX = "_enhancr"
MAX_NAME_TRIES = 1000
DISCARD_TRIES = 10
DISCARD_WAIT_SECONDS = 0.1


def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> Path:
    job_id = plan["jobId"]
    workspace = Path(tempfile.mkdtemp(prefix="enhancr-"))
    target = _preview_target(plan) if _is_preview(plan) else _target(plan)
    part = target.with_name(f"{target.stem}.part.mkv")

    try:
        raise_if_cancelled(cancel.is_set)
        prepare_engines(plan, channel, cancel)

        channel.send(Stage(job_id, "render", "Rendering"))
        context = RenderContext(
            plan,
            _legs(plan),
            workspace,
            part,
            channel,
            cancel,
            disk_free=shutil.disk_usage,
        )
        codec = render_stream(context)

        channel.send(Stage(job_id, "mux", "Muxing"))
        final = (
            _remux(part, target)
            if _is_preview(plan)
            else _mux(plan, (part, target), codec, channel)
        )
        channel.send(Log(job_id, f"Saved to {final}"))
    except BaseException:
        for leftover in (part, target):
            leftover.unlink(missing_ok=True)
        raise
    finally:
        _discard(workspace, job_id, channel)

    return final


def _legs(plan: dict[str, Any]) -> list[Leg]:
    """The chain cut where its models are, judged at the video's own size."""
    video = probe.describe(probe.read(Path(plan["source"])))

    return split(plan["steps"], video["width"], video["height"])


def _is_preview(plan: dict[str, Any]) -> bool:
    return plan.get("range") is not None


def _discard(workspace: Path, job_id: str, channel: Channel) -> None:
    """Removes the job's temp folder, retrying briefly while Windows releases handles."""
    for _ in range(DISCARD_TRIES):
        try:
            shutil.rmtree(workspace)
            return
        except OSError:
            time.sleep(DISCARD_WAIT_SECONDS)

    channel.send(Log(job_id, f"The temporary folder could not be removed: {workspace}"))


def _target(plan: dict[str, Any]) -> Path:
    """Where the file lands: next to the source's name, never overwriting an older render."""
    output = plan["output"]
    directory = Path(output["directory"])

    try:
        directory.mkdir(parents=True, exist_ok=True)
    except OSError as error:
        raise BackendError(
            PIPELINE_FAILED, f"cannot write to the output folder {directory}: {error}"
        ) from error

    stem = Path(plan["source"]).stem + NAME_SUFFIX
    for attempt in range(MAX_NAME_TRIES):
        candidate = (
            directory / f"{stem}{'' if attempt == 0 else f'-{attempt + 1}'}.{output['container']}"
        )
        if not candidate.exists():
            return candidate

    raise BackendError(PIPELINE_FAILED, f"too many files already named {stem} in {directory}")


def _preview_target(plan: dict[str, Any]) -> Path:
    """A preview is named by its id in the folder the app gave it; nothing else writes there."""
    directory = Path(plan["output"]["directory"])
    directory.mkdir(parents=True, exist_ok=True)
    return directory / f"{plan['jobId']}.mp4"


def _remux(part: Path, target: Path) -> Path:
    """The rendered stretch in a file the app's player opens at once: MP4, video alone."""
    _ffmpeg(
        ["-i", str(part), "-map", "0:v:0", "-c", "copy", "-movflags", "+faststart", "-f", "mp4"],
        target,
        "the preview could not be written",
    )
    part.unlink(missing_ok=True)
    return target


def _ffmpeg(args: list[str], target: Path, failure: str) -> None:
    """Runs ffmpeg into `target`; a failure names its last complaint."""
    result = subprocess.run(
        [str(runtime.ffmpeg_path()), "-y", "-loglevel", "error", *args, str(target)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=runtime.engine_env(),
        check=False,
    )

    if result.returncode != 0 or not target.exists():
        reason = result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "no output"
        raise BackendError(PIPELINE_FAILED, f"{failure} — {reason}")


def _mux(plan: dict[str, Any], paths: tuple[Path, Path], codec: str, channel: Channel) -> Path:
    part, target = paths
    job_id = plan["jobId"]
    container = plan["output"]["container"]

    try:
        streams = probe.streams(probe.read(Path(plan["source"])))
    except BackendError as error:
        channel.send(
            Log(job_id, f"Could not list the source's tracks ({error.message}) — video only")
        )
        streams = []

    mux = mux_plan(container, codec, streams)

    for note in mux.notes if mux else ():
        channel.send(Log(job_id, note))

    if mux is None:
        os.replace(part, target)
        return target

    _ffmpeg(
        ["-i", str(part), "-i", plan["source"], *mux.args, "-f", MUXER[container]],
        target,
        "muxing failed",
    )
    part.unlink(missing_ok=True)
    return target
