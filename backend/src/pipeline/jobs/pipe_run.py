"""One run of the VSPipe → ffmpeg pipe: both processes from start to exit, and what they say.

VSPipe builds the chain from a plan and announces the clip it is about to send — the facts
ffmpeg is configured with. From then on the pipe carries the frames and this reads what the
two processes say: the job's progress, its log lines and whether the card ran out of memory.
A pass saved to disk is measured against the room the disk has, and the run stops as soon as
the pass is bound not to fit.
"""

from __future__ import annotations

import subprocess
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, TextIO

from .. import runtime
from ..errors import DISK_SPACE, INTERNAL, BackendError
from ..protocol import Log, Outlet, Progress
from .disk_room import CHECK_SECONDS, DiskWatch, shortfall
from .memory_watch import MemoryWatch
from .prepare import raise_if_cancelled
from .progress import Finished, Info, Line, Measured, ProgressTracker
from .render_check import check_render, vspipe_failure

if TYPE_CHECKING:
    from collections.abc import Callable

    from ..processes.tree import ProcessTree
    from .disk_room import SavedPass
    from .tally import Tally

POLL_SECONDS = 0.05
CHAIN_SCRIPT = Path(__file__).resolve().parents[1] / "render" / "chain.py"


@dataclass(frozen=True, slots=True)
class PipeRun:
    """What one run of the pipe is given: the plan VSPipe builds the chain from, the files it has
    to leave written (`files`: the leg's own and, for the last leg of a block, its copy), what the
    run says (`sink`) and how its frames count (`tally`, as the work of leg `index`). A leg that
    saves its pass for the next one is given its account in `saved`; the last leg is not watched.
    `script` is what VSPipe builds the clip with: the chain's, or the canvas's for an export.
    """

    plan_path: Path
    files: tuple[Path, ...]
    encode: Callable[[Info], tuple[list[str], str]]
    tally: Tally
    index: int
    sink: tuple[Outlet, str]
    cancel: threading.Event
    saved: SavedPass | None = None
    script: Path = CHAIN_SCRIPT


def run_pipe(run: PipeRun, tree: ProcessTree) -> tuple[Info, str]:
    """One leg from VSPipe to its file: what it announced and the codec family it wrote."""
    vspipe = _start(
        tree,
        [
            str(runtime.vspipe_path()),
            "--arg",
            f"plan={run.plan_path}",
            "-c",
            "y4m",
            "-p",
            str(run.script),
            "-",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    tracker = ProgressTracker()
    memory = MemoryWatch()
    disk = DiskWatch()
    info = _await_clip(vspipe, tracker, memory, run.sink)
    run.tally.opened(run.index, info.frames)
    command, codec = run.encode(info)
    encoder = _start(tree, command, stdin=vspipe.stdout, stderr=subprocess.PIPE)
    if vspipe.stdout is not None:
        vspipe.stdout.close()

    args = _PumpArgs(run, vspipe, encoder, tree, tracker, memory, disk, info.frames)
    written = _pump(args)
    raise_if_cancelled(run.cancel.is_set)
    check_render(
        vspipe.wait(),
        encoder.wait(),
        written,
        info.frames,
        run.files,
        out_of_memory=memory.exhausted,
        disk_full=disk.full,
    )

    return info, codec


@dataclass(frozen=True, slots=True)
class _PumpArgs:
    run: PipeRun
    vspipe: subprocess.Popen[str]
    ffmpeg: subprocess.Popen[str]
    tree: ProcessTree
    tracker: ProgressTracker
    memory: MemoryWatch
    disk: DiskWatch
    total: int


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
    memory: MemoryWatch,
    sink: tuple[Outlet, str],
) -> Info:
    """Waits for the script's announcement — the facts ffmpeg is configured with."""
    channel, job_id = sink

    for line in _pipe(vspipe, "stderr"):
        memory.feed(line)
        for outcome in tracker.feed(line, time.monotonic()):
            if isinstance(outcome, Info):
                return outcome

            if isinstance(outcome, Line):
                channel.send(Log(job_id, outcome.text))

    code = vspipe.wait()
    failure = vspipe_failure(code, memory.exhausted)
    raise BackendError(failure.code, f"the render could not start ({failure.message})")


def _pump(args: _PumpArgs) -> int | None:
    """Streams both processes' output until both exit. Returns the frames VSPipe wrote.

    Raises `disk-space` when it closed them because the pass being saved will not fit."""
    written: list[int] = []
    vspipe_errors = _pipe(args.vspipe, "stderr")
    ffmpeg_errors = _pipe(args.ffmpeg, "stderr")

    readers = [
        threading.Thread(target=_read_vspipe, args=(vspipe_errors, args, written), daemon=True),
        threading.Thread(target=_read_ffmpeg, args=(ffmpeg_errors, args), daemon=True),
    ]
    for reader in readers:
        reader.start()

    short = _hold(args)

    for reader in readers:
        reader.join()

    if short is not None:
        raise BackendError(DISK_SPACE, short)

    return written[-1] if written else None


def _hold(args: _PumpArgs) -> str | None:
    """Waits for both processes to exit, or closes them first: when the job is cancelled, or
    when the pass being saved will not fit on the disk. Returns why the disk closed them."""
    channel, job_id = args.run.sink
    checked = float("-inf")

    while args.vspipe.poll() is None or args.ffmpeg.poll() is None:
        if args.run.cancel.wait(POLL_SECONDS):
            channel.send(Log(job_id, "Rendering stopped"))
            args.tree.close()
            return None

        now = time.monotonic()
        saved = args.run.saved
        if saved is not None and now - checked >= CHECK_SECONDS:
            checked = now
            short = shortfall(saved, args.total)
            if short is not None:
                channel.send(Log(job_id, short))
                args.tree.close()
                return short

    return None


def _read_vspipe(stream: TextIO, args: _PumpArgs, written: list[int]) -> None:
    channel, job_id = args.run.sink
    last_fps: float | None = None

    for line in stream:
        args.memory.feed(line)
        for outcome in args.tracker.feed(line, time.monotonic()):
            if isinstance(outcome, Measured):
                last_fps = outcome.fps or last_fps
                place = args.run.tally.standing(outcome.frame, outcome.fps)
                channel.send(
                    Progress(job_id, place.frame, place.total, place.fps, place.eta_seconds)
                )
            elif isinstance(outcome, Finished):
                written.append(outcome.frames)
                place = args.run.tally.standing(outcome.frames, last_fps)
                # The end of the last leg is the end of the file: nothing is left, even unmeasured.
                left = 0.0 if place.frame == place.total else place.eta_seconds
                channel.send(Progress(job_id, place.frame, place.total, place.fps, left))
            elif isinstance(outcome, Line):
                channel.send(Log(job_id, outcome.text))


def _read_ffmpeg(stream: TextIO, args: _PumpArgs) -> None:
    channel, job_id = args.run.sink

    for line in stream:
        args.disk.feed(line)
        if line.strip():
            channel.send(Log(job_id, line.rstrip()))


def _pipe(process: subprocess.Popen[str], stream: str) -> TextIO:
    captured = getattr(process, stream)
    if captured is None:
        cmd = process.args[0] if isinstance(process.args, (list, tuple)) else process.args
        raise BackendError(INTERNAL, f"{cmd} was started without its {stream} captured")

    return captured
