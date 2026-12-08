"""Streaming render stage: each leg of the chain through its own VSPipe → ffmpeg pipe.

A leg ends where the next model begins, so one model holds the card at a time. The last leg
encodes the file; every other writes what its model made to disk without loss, and the next one
reads it from there. The passes live in the job's folder and go with it.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import partial
from typing import TYPE_CHECKING, Any

from .. import runtime
from ..encode.plan import (
    COPY_ENCODERS,
    COPY_PIXEL_FORMAT,
    RANGE_IN,
    color_args,
    encode_args,
    encoder_candidates,
)
from ..errors import BAD_REQUEST, INTERNAL, BackendError
from ..protocol import Log, Outlet
from .control import held_tree
from .disk_room import MEBIBYTE, SavedPass
from .encoder_select import codec_family, pick_encoder
from .pipe_run import PipeRun, run_pipe
from .tally import Tally

if TYPE_CHECKING:
    import threading
    from collections.abc import Callable
    from pathlib import Path

    from ..processes.tree import ProcessTree
    from ..render.legs import Leg
    from .disk_room import Usage
    from .progress import Info

# How a saved pass is written: FFV1, every frame a key frame, in Matroska — the pipe's own format,
# nothing lost, and any frame there the moment the next leg asks for it.
SAVED_PASS = ("-c:v", "ffv1", "-g", "1", "-slices", "16", "-slicecrc", "1")


@dataclass(frozen=True, slots=True)
class RenderContext:
    plan: dict[str, Any]  # the whole job: each leg is given it with its own steps
    legs: list[Leg]
    workspace: Path  # the legs' plans and saved passes, gone when the job ends
    part: Path
    channel: Outlet
    cancel: threading.Event
    disk_free: Callable[[Path], Usage]  # shutil.disk_usage, written where execute.py builds this
    copy: Path | None = None  # a block: what the browser plays, written beside the master
    trim: tuple[int, int] | None = None  # the pipe's frames the files keep, `[first, last)`


@dataclass(frozen=True, slots=True)
class Rendered:
    """What the chain delivered: the codec family its file is written with, and the picture as
    it announced it — frames, size and rate."""

    codec: str
    info: Info


def render_stream(ctx: RenderContext) -> Rendered:
    """Each leg of the chain through one pipe, all but the last saved to disk."""
    with held_tree(ctx.cancel) as tree:
        return _render(ctx, tree)


def _render(ctx: RenderContext, tree: ProcessTree) -> Rendered:
    job_id = ctx.plan["jobId"]
    tally = Tally([leg.multiplier for leg in ctx.legs])
    entry: dict[str, Any] | None = None
    codec = ""
    last: Info | None = None

    for index, leg in enumerate(ctx.legs):
        plan_path = ctx.workspace / f"leg-{index}.json"
        plan_path.write_text(
            json.dumps({**ctx.plan, "steps": leg.steps, "entry": entry}), encoding="utf-8"
        )
        target = ctx.part if not leg.saved else ctx.workspace / f"pass-{index}.mkv"
        saved = (
            SavedPass(ctx.workspace / f"leg-{index}.progress", ctx.disk_free) if leg.saved else None
        )
        files = (target, ctx.copy) if ctx.copy is not None and saved is None else (target,)
        run = PipeRun(
            plan_path,
            files,
            partial(_encoder_command, ctx, target, saved),
            tally,
            index,
            (ctx.channel, job_id),
            ctx.cancel,
            saved,
        )
        info, written = run_pipe(run, tree)

        if saved is not None:
            entry = _entry(target, info)
            size = target.stat().st_size // MEBIBYTE
            ctx.channel.send(
                Log(
                    job_id,
                    f"Pass {index + 1} of {len(ctx.legs)} saved: {info.width}×{info.height}, "
                    f"{info.frames} frames, {size} MB",
                )
            )
        else:
            codec, last = written, info

    if last is None:
        raise BackendError(INTERNAL, "the chain has no leg that writes a file")

    return Rendered(codec, last)


def _encoder_command(
    ctx: RenderContext, target: Path, saved: SavedPass | None, info: Info
) -> tuple[list[str], str]:
    """ffmpeg's command for the leg, and the codec family it writes — nothing for a saved pass."""
    copy = ctx.copy

    if copy is not None and saved is None:
        return _master_and_copy(ctx, copy, info)

    video, codec = (SAVED_PASS, "") if saved is not None else _file(ctx, info)

    # A saved pass keeps an account of itself while it is written: it is what the disk is judged by.
    account = ["-progress", str(saved.account)] if saved is not None else []

    return (
        [
            str(runtime.ffmpeg_path()),
            "-y",
            "-loglevel",
            "error",
            *account,
            "-i",
            "pipe:0",
            "-vf",
            RANGE_IN,
            *video,
            *color_args(info.matrix, info.transfer, info.primaries),
            "-f",
            "matroska",
            str(target),
        ],
        codec,
    )


def _file(ctx: RenderContext, info: Info) -> tuple[list[str], str]:
    """How the leg writes the file the person asked for."""
    output = ctx.plan["output"]
    encoder, pixel_format = pick_encoder(
        runtime.ffmpeg_path(),
        encoder_candidates(output["container"], output["videoCodec"], output["hardwareEncoder"]),
        info,
        (ctx.channel, ctx.plan["jobId"]),
    )

    return encode_args(encoder, output["quality"], pixel_format), codec_family(encoder)


def _master_and_copy(ctx: RenderContext, copy: Path, info: Info) -> tuple[list[str], str]:
    """A block's last leg: the master and its copy from the one pipe, keeping the block's frames
    and cutting off the context its models needed."""
    first, last = ctx.trim if ctx.trim is not None else (0, info.frames)

    if last > info.frames:
        raise BackendError(
            BAD_REQUEST,
            f"the source has fewer frames than the block was cut for: "
            f"{info.frames} came where {last} were needed",
        )

    encoder, pixel_format = pick_encoder(
        runtime.ffmpeg_path(),
        COPY_ENCODERS,
        info,
        (ctx.channel, ctx.plan["jobId"]),
        pixel_format=COPY_PIXEL_FORMAT,
    )
    color = color_args(info.matrix, info.transfer, info.primaries)
    kept = (
        f"[0:v]{RANGE_IN},"
        f"trim=start_frame={first}:end_frame={last},setpts=PTS-STARTPTS,split=2[master][copy]"
    )

    return (
        [
            str(runtime.ffmpeg_path()),
            "-y",
            "-loglevel",
            "error",
            "-i",
            "pipe:0",
            "-filter_complex",
            kept,
            "-map",
            "[master]",
            *SAVED_PASS,
            *color,
            "-f",
            "matroska",
            str(ctx.part),
            "-map",
            "[copy]",
            *encode_args(encoder, ctx.plan["output"]["quality"], pixel_format),
            *color,
            "-f",
            "matroska",
            str(copy),
        ],
        codec_family(encoder),
    )


def _entry(target: Path, info: Info) -> dict[str, Any]:
    """What the next leg is told about the pass it starts from."""
    return {
        "path": str(target),
        "frames": info.frames,
        "fpsNum": info.fps_num,
        "fpsDen": info.fps_den,
    }
