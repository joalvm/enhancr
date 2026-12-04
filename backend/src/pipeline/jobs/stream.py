"""Streaming render stage: VSPipe into ffmpeg over a single pipe without frames on disk."""

from __future__ import annotations

import subprocess
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, TextIO

from .. import runtime
from ..encode.plan import color_args, encode_args
from ..errors import INTERNAL, BackendError
from ..protocol import Channel, Log, Progress
from .control import held_tree
from .encoder_select import codec_family, pick_encoder
from .memory_watch import MemoryWatch
from .prepare import raise_if_cancelled
from .progress import Finished, Info, Line, Measured, ProgressTracker
from .render_check import check_render, vspipe_failure

if TYPE_CHECKING:
    from ..processes.tree import ProcessTree

POLL_SECONDS = 0.05
CHAIN_SCRIPT = Path(__file__).resolve().parents[1] / "render" / "chain.py"


@dataclass(frozen=True, slots=True)
class RenderContext:
    plan: dict[str, Any]
    plan_path: Path
    part: Path
    channel: Channel
    cancel: threading.Event


@dataclass(frozen=True, slots=True)
class _PumpArgs:
    vspipe: subprocess.Popen[str]
    ffmpeg: subprocess.Popen[str]
    tree: ProcessTree
    tracker: ProgressTracker
    watch: MemoryWatch
    channel: Channel
    job_id: str
    cancel: threading.Event


def render_stream(ctx: RenderContext) -> str:
    """VSPipe into ffmpeg through one pipe. Returns the codec family written."""
    job_id = ctx.plan["jobId"]
    ffmpeg = runtime.ffmpeg_path()
    with held_tree(ctx.cancel) as tree:
        return _render(ctx, tree, job_id, ffmpeg)


def _render(ctx: RenderContext, tree: ProcessTree, job_id: str, ffmpeg: Path) -> str:
    vspipe = _start(
        tree,
        [
            str(runtime.vspipe_path()),
            "--arg",
            f"plan={ctx.plan_path}",
            "-c",
            "y4m",
            "-p",
            str(CHAIN_SCRIPT),
            "-",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    tracker = ProgressTracker()
    watch = MemoryWatch()
    info = _await_clip(vspipe, tracker, watch, (ctx.channel, job_id))
    output = ctx.plan["output"]
    encoder, pixel_format = pick_encoder(ffmpeg, output, info, (ctx.channel, job_id))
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
            str(ctx.part),
        ],
        stdin=vspipe.stdout,
        stderr=subprocess.PIPE,
    )
    if vspipe.stdout is not None:
        vspipe.stdout.close()

    pump_args = _PumpArgs(
        vspipe, encoder_process, tree, tracker, watch, ctx.channel, job_id, ctx.cancel
    )
    written = _pump(pump_args)
    raise_if_cancelled(ctx.cancel.is_set)
    check_render(
        vspipe.wait(),
        encoder_process.wait(),
        written,
        info.frames,
        ctx.part,
        out_of_memory=watch.exhausted,
    )
    return codec_family(encoder)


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
    vspipe: subprocess.Popen[str],
    tracker: ProgressTracker,
    watch: MemoryWatch,
    sink: tuple[Channel, str],
) -> Info:
    """Waits for the script's announcement — the facts ffmpeg is configured with."""
    channel, job_id = sink

    for line in _pipe(vspipe, "stderr"):
        watch.feed(line)
        for outcome in tracker.feed(line, time.monotonic()):
            if isinstance(outcome, Info):
                return outcome

            _forward(outcome, channel, job_id)

    code = vspipe.wait()
    failure = vspipe_failure(code, watch.exhausted)
    raise BackendError(failure.code, f"the render could not start ({failure.message})")


def _pump(args: _PumpArgs) -> int | None:
    """Streams both processes' output until both exit. Returns the frames VSPipe wrote."""
    written: list[int] = []
    vspipe_errors = _pipe(args.vspipe, "stderr")
    ffmpeg_errors = _pipe(args.ffmpeg, "stderr")

    readers = [
        threading.Thread(
            target=_read_vspipe,
            args=(vspipe_errors, args, written),
            daemon=True,
        ),
        threading.Thread(
            target=_read_ffmpeg,
            args=(ffmpeg_errors, args.channel, args.job_id),
            daemon=True,
        ),
    ]
    for reader in readers:
        reader.start()

    while args.vspipe.poll() is None or args.ffmpeg.poll() is None:
        if args.cancel.wait(POLL_SECONDS):
            args.channel.send(Log(args.job_id, "Rendering stopped"))
            args.tree.close()
            break

    for reader in readers:
        reader.join()

    return written[-1] if written else None


def _read_vspipe(stream: TextIO, args: _PumpArgs, written: list[int]) -> None:
    channel, job_id = args.channel, args.job_id
    last_fps: float | None = None

    for line in stream:
        args.watch.feed(line)
        for outcome in args.tracker.feed(line, time.monotonic()):
            if isinstance(outcome, Measured) and outcome.fps:
                last_fps = outcome.fps

            if isinstance(outcome, Finished):
                written.append(outcome.frames)
                channel.send(Progress(job_id, outcome.frames, outcome.frames, last_fps, 0.0))
                continue

            _forward(outcome, channel, job_id)


def _read_ffmpeg(stream: TextIO, channel: Channel, job_id: str) -> None:
    for line in stream:
        if line.strip():
            channel.send(Log(job_id, line.rstrip()))


def _pipe(process: subprocess.Popen[str], stream: str) -> TextIO:
    captured = getattr(process, stream)
    if captured is None:
        cmd = process.args[0] if isinstance(process.args, (list, tuple)) else process.args
        raise BackendError(INTERNAL, f"{cmd} was started without its {stream} captured")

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
