"""Runs one plan from engines to file — what a job does, in order.

1. engines — any model without one is compiled for this machine, or routed
   through the ONNX runtime when the machine has no TensorRT builder.
2. render  — VSPipe evaluates the chain and ffmpeg encodes, joined by a pipe;
   no frame ever lands on disk.
3. mux     — the source's audio, subtitles and chapters go back on the video
   without touching it.

Every outcome is checked: both exit codes, and the frames written against the
frames the clip promised. A cancelled job takes its processes down with it.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any, TextIO

from .. import runtime
from ..encode import encoders
from ..encode.mux import MUXER, mux_plan
from ..encode.plan import (
    choose_pix_fmt,
    color_args,
    encode_args,
    encoder_candidates,
    pix_fmt,
)
from ..engines.builder import engine_ceiling
from ..engines.fit import Build, build_engine_resilient
from ..errors import CANCELLED, INTERNAL, PIPELINE_FAILED, UNAVAILABLE, BackendError
from ..processes.tree import ProcessTree
from ..protocol import Channel, Log, Progress, Stage
from ..system import probe
from .progress import Finished, Info, Line, Measured, ProgressTracker
from .render_check import check_render

POLL_SECONDS = 0.05
NAME_SUFFIX = "_enhancr"
MAX_NAME_TRIES = 1000
DISCARD_TRIES = 10
DISCARD_WAIT_SECONDS = 0.1


def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
    job_id = plan["jobId"]
    workspace = Path(tempfile.mkdtemp(prefix="enhancr-"))
    target = _target(plan)
    part = target.with_name(f"{target.stem}.part.mkv")

    try:
        _raise_if_cancelled(cancel.is_set)
        _engines(plan, channel, cancel)

        plan_path = workspace / "plan.json"
        plan_path.write_text(json.dumps(plan), encoding="utf-8")

        channel.send(Stage(job_id, "render", "Rendering"))
        codec = _render(plan, plan_path, part, channel, cancel)

        channel.send(Stage(job_id, "mux", "Muxing"))
        final = _mux(plan, part, target, codec, channel)
        channel.send(Log(job_id, f"Saved to {final}"))
    except BaseException:
        # Nothing half-made stays behind in the output folder.
        for leftover in (part, target):
            leftover.unlink(missing_ok=True)

        raise
    finally:
        _discard(workspace, job_id, channel)


def _discard(workspace: Path, job_id: str, channel: Channel) -> None:
    """Takes the job's folder away.

    A render that was just killed can still hold its plan file for an instant on
    Windows, so the folder is asked for again a few times. One that will not go
    is said out loud: left in silence, every cancelled job would leave one behind.
    """
    for _ in range(DISCARD_TRIES):
        try:
            shutil.rmtree(workspace)
            return
        except OSError:
            time.sleep(DISCARD_WAIT_SECONDS)

    channel.send(Log(job_id, f"The temporary folder could not be removed: {workspace}"))


def _target(plan: dict[str, Any]) -> Path:
    """Where the file lands: next to the source's name, never on top of an older render."""
    output = plan["output"]
    directory = Path(output["directory"])

    try:
        directory.mkdir(parents=True, exist_ok=True)
    except OSError as error:
        raise BackendError(PIPELINE_FAILED, f"cannot write to the output folder {directory}: {error}") from error

    stem = Path(plan["source"]).stem + NAME_SUFFIX
    for attempt in range(MAX_NAME_TRIES):
        candidate = directory / f"{stem}{'' if attempt == 0 else f'-{attempt + 1}'}.{output['container']}"
        if not candidate.exists():
            return candidate

    raise BackendError(PIPELINE_FAILED, f"too many files already named {stem} in {directory}")


def _raise_if_cancelled(cancelled: Callable[[], bool]) -> None:
    if cancelled():
        raise BackendError(CANCELLED, "Cancelled by the user")


def _engines(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
    """Compiles what is missing, then writes into each inference where it will run."""
    job_id = plan["jobId"]

    for inference, label, streams in _inferences(plan):
        if inference["engine"] is None:
            build = Build(
                onnx=Path(inference["onnx"]),
                model_id=inference["modelId"],
                streams=streams,
                on_output=lambda line: channel.send(Log(job_id, line)),
                should_stop=cancel.is_set,
            )
            _engine(inference, label, channel, job_id, build)

        inference["namespace"], inference["plugin"] = _runtime(inference["engine"])


def _runtime(engine: str | None) -> tuple[str, str]:
    """The vs-mlrt plugin a model runs through: TensorRT with an engine, the ONNX runtime without one."""
    if engine is not None:
        return "trt_rtx", str(runtime.plugin_path("vstrt_rtx.dll"))

    return "ov", str(runtime.plugin_path("vsov.dll"))


def _inferences(plan: dict[str, Any]) -> Iterator[tuple[dict[str, Any], str, int]]:
    """Every inference a plan runs, with what it is called and how many streams feed it."""
    for step in plan["steps"]:
        if "inference" in step:
            yield step["inference"], step["model"], step["streams"]

        if step["kind"] != "restore":
            continue

        if step["denoise"]["enabled"]:
            yield step["denoise"]["inference"], step["denoise"]["inference"]["modelId"], step["denoise"]["streams"]

        if step["faces"]["enabled"]:
            yield step["faces"]["det"], "YuNet face detection", 1
            yield step["faces"]["face"], "CodeFormer face restoration", 1


def _engine(
    inference: dict[str, Any],
    label: str,
    channel: Channel,
    job_id: str,
    build: Build,
) -> None:
    if runtime.trtexec_path() is None:
        if inference.get("tensorrtOnly"):
            raise BackendError(
                UNAVAILABLE,
                f"{label} needs the TensorRT builder, which the runtime does not have",
            )

        channel.send(
            Log(job_id, f"{label}: no TensorRT builder — running through the ONNX runtime (slower)")
        )
        return

    channel.send(Stage(job_id, "engine", f"Compiling engine · {label}"))

    engine = build_engine_resilient(build)

    if build.should_stop is not None:
        _raise_if_cancelled(build.should_stop)

    ceiling = engine_ceiling(engine)
    inference["engine"] = str(engine)
    inference["ceiling"] = list(ceiling) if ceiling else None
    channel.send(Log(job_id, f"Engine ready · {engine.name}"))


def _render(
    plan: dict[str, Any],
    plan_path: Path,
    part: Path,
    channel: Channel,
    cancel: threading.Event,
) -> str:
    """VSPipe into ffmpeg through one pipe. Returns the codec family the file was written with."""
    job_id = plan["jobId"]
    ffmpeg = runtime.ffmpeg_path()
    tree = ProcessTree()
    vspipe = _start(
        tree,
        [
            str(runtime.vspipe_path()),
            "--arg",
            f"plan={plan_path}",
            "-c",
            "y4m",
            "-p",
            str(CHAIN_SCRIPT),
            "-",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        tracker = ProgressTracker()
        info = _await_clip(vspipe, tracker, channel, job_id)

        output = plan["output"]
        encoder, pixel_format = _pick_encoder(ffmpeg, output, info, channel, job_id)

        encoder_process = _start(
            tree,
            [
                str(ffmpeg),
                "-y",
                "-loglevel",
                "error",
                "-i",
                "pipe:0",
                *encode_args(encoder, output["quality"], pixel_format),
                *color_args(info.matrix, info.transfer, info.primaries, info.range),
                "-f",
                "matroska",
                str(part),
            ],
            stdin=vspipe.stdout,
            stderr=subprocess.PIPE,
        )

        vspipe.stdout.close()  # the writers' end belongs to ffmpeg now

        written = _pump(vspipe, encoder_process, tree, tracker, channel, job_id, cancel)

        # A cancelled render is a cancellation, not a broken pipe — it is checked first.
        _raise_if_cancelled(cancel.is_set)
        check_render(vspipe.wait(), encoder_process.wait(), written, info.frames, part)

        return _codec_of(encoder)
    finally:
        tree.close()


def _pick_encoder(
    ffmpeg: Path, output: dict[str, Any], info: Info, channel: Channel, job_id: str
) -> tuple[str, str]:
    """The first encoder this machine can really use for the clip, and the pixel format it writes."""
    candidates = encoder_candidates(output["container"], output["videoCodec"], output["hardwareEncoder"])
    wanted = pix_fmt(info.format)

    for name in candidates:
        pixel_format = choose_pix_fmt(wanted, encoders.pixel_formats(ffmpeg, name))

        if not encoders.works(ffmpeg, name, info.width, info.height, pixel_format):
            continue

        if name != candidates[0]:
            channel.send(
                Log(
                    job_id,
                    f"{candidates[0]} cannot encode {info.width}×{info.height} on this machine "
                    f"— using {name}",
                )
            )

        if pixel_format != wanted:
            channel.send(Log(job_id, f"{name} cannot write {wanted} — writing {pixel_format} instead"))

        return name, pixel_format

    raise BackendError(
        UNAVAILABLE,
        f"no encoder on this machine can write {info.width}×{info.height}: tried {', '.join(candidates)}",
    )


def _start(tree: ProcessTree, command: list[str], **pipes: Any) -> subprocess.Popen[str]:
    """A process of the render — tied to the tree the moment it exists."""
    streams: dict[str, Any] = {
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
    }
    streams.update(pipes)

    process = subprocess.Popen(
        command,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=runtime.engine_env(),
        **streams,
    )
    tree.add(process)

    return process


def _await_clip(
    vspipe: subprocess.Popen[str], tracker: ProgressTracker, channel: Channel, job_id: str
) -> Info:
    """Waits for the script's announcement — the facts ffmpeg is configured with."""
    for line in _pipe(vspipe, "stderr"):
        for outcome in tracker.feed(line, time.monotonic()):
            if isinstance(outcome, Info):
                return outcome

            _forward(outcome, channel, job_id)

    raise BackendError(
        PIPELINE_FAILED,
        f"the render could not start (VSPipe exited with code {vspipe.wait()}) — the cause is in the log",
    )


def _pump(
    vspipe: subprocess.Popen[str],
    ffmpeg: subprocess.Popen[str],
    tree: ProcessTree,
    tracker: ProgressTracker,
    channel: Channel,
    job_id: str,
    cancel: threading.Event,
) -> int | None:
    """Streams both processes' output to the user until they both exit. Returns the frames VSPipe wrote."""
    written: list[int] = []
    vspipe_errors = _pipe(vspipe, "stderr")
    ffmpeg_errors = _pipe(ffmpeg, "stderr")

    speed: list[float | None] = [None]

    def from_vspipe() -> None:
        for line in vspipe_errors:
            for outcome in tracker.feed(line, time.monotonic()):
                if isinstance(outcome, Measured) and outcome.fps:
                    speed[0] = outcome.fps

                if isinstance(outcome, Finished):
                    written.append(outcome.frames)
                    # VSPipe's last progress line can precede its last frame: the
                    # tally closes the bar at 100 % whatever the clip's length.
                    channel.send(Progress(job_id, outcome.frames, outcome.frames, speed[0], 0.0))
                    continue

                _forward(outcome, channel, job_id)

    def from_ffmpeg() -> None:
        for line in ffmpeg_errors:
            if line.strip():
                channel.send(Log(job_id, line.rstrip()))

    readers = [
        threading.Thread(target=from_vspipe, daemon=True),
        threading.Thread(target=from_ffmpeg, daemon=True),
    ]
    for reader in readers:
        reader.start()

    while vspipe.poll() is None or ffmpeg.poll() is None:
        if cancel.wait(POLL_SECONDS):
            channel.send(Log(job_id, "Rendering stopped"))
            tree.close()
            break

    for reader in readers:
        reader.join()

    return written[-1] if written else None


def _pipe(process: subprocess.Popen[str], stream: str) -> TextIO:
    """One of a process's captured streams — it was asked for, so it is there."""
    captured = getattr(process, stream)
    if captured is None:
        raise BackendError(INTERNAL, f"{process.args[0]} was started without its {stream} captured")

    return captured


def _forward(outcome: Any, channel: Channel, job_id: str) -> None:
    if isinstance(outcome, Line):
        channel.send(Log(job_id, outcome.text))
    elif isinstance(outcome, Measured):
        channel.send(
            Progress(
                job_id=job_id,
                frame=outcome.frame,
                total_frames=outcome.total,
                fps=outcome.fps,
                eta_seconds=outcome.eta_seconds,
            )
        )


def _mux(plan: dict[str, Any], part: Path, target: Path, codec: str, channel: Channel) -> Path:
    job_id = plan["jobId"]
    container = plan["output"]["container"]

    try:
        streams = probe.streams(probe.read(Path(plan["source"])))
    except BackendError as error:
        channel.send(Log(job_id, f"Could not list the source's tracks ({error.message}) — video only"))
        streams = []

    mux = mux_plan(container, codec, streams)

    for note in mux.notes if mux else ():
        channel.send(Log(job_id, note))

    if mux is None:
        os.replace(part, target)
        return target

    ffmpeg = runtime.ffmpeg_path()
    result = subprocess.run(
        [
            str(ffmpeg),
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(part),
            "-i",
            plan["source"],
            *mux.args,
            "-f",
            MUXER[container],
            str(target),
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=runtime.engine_env(),
        check=False,
    )

    if result.returncode != 0 or not target.exists():
        reason = result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "no output"
        raise BackendError(PIPELINE_FAILED, f"muxing failed — {reason}")

    part.unlink(missing_ok=True)

    return target


def _codec_of(encoder: str) -> str:
    for family in ("hevc", "h264", "av1"):
        if family in encoder:
            return family

    return "vp9"


CHAIN_SCRIPT = Path(__file__).resolve().parents[1] / "render" / "chain.py"
