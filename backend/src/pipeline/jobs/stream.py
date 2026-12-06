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
from ..encode.plan import color_args, encode_args
from ..protocol import Channel, Log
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
    channel: Channel
    cancel: threading.Event
    disk_free: Callable[[Path], Usage]  # shutil.disk_usage, written where execute.py builds this


def render_stream(ctx: RenderContext) -> str:
    """Each leg of the chain through one pipe, all but the last saved to disk.

    Returns the codec family written."""
    with held_tree(ctx.cancel) as tree:
        return _render(ctx, tree)


def _render(ctx: RenderContext, tree: ProcessTree) -> str:
    job_id = ctx.plan["jobId"]
    tally = Tally([leg.multiplier for leg in ctx.legs])
    entry: dict[str, Any] | None = None
    codec = ""

    for index, leg in enumerate(ctx.legs):
        plan_path = ctx.workspace / f"leg-{index}.json"
        plan_path.write_text(
            json.dumps({**ctx.plan, "steps": leg.steps, "entry": entry}), encoding="utf-8"
        )
        target = ctx.part if not leg.saved else ctx.workspace / f"pass-{index}.mkv"
        saved = (
            SavedPass(ctx.workspace / f"leg-{index}.progress", ctx.disk_free) if leg.saved else None
        )
        run = PipeRun(
            plan_path,
            target,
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
            codec = written

    return codec


def _encoder_command(
    ctx: RenderContext, target: Path, saved: SavedPass | None, info: Info
) -> tuple[list[str], str]:
    """ffmpeg's command for the leg, and the codec family it writes — nothing for a saved pass."""
    if saved is not None:
        video, codec = SAVED_PASS, ""
    else:
        output = ctx.plan["output"]
        encoder, pixel_format = pick_encoder(
            runtime.ffmpeg_path(), output, info, (ctx.channel, ctx.plan["jobId"])
        )
        video, codec = encode_args(encoder, output["quality"], pixel_format), codec_family(encoder)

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
            *video,
            *color_args(info.matrix, info.transfer, info.primaries, info.range),
            "-f",
            "matroska",
            str(target),
        ],
        codec,
    )


def _entry(target: Path, info: Info) -> dict[str, Any]:
    """What the next leg is told about the pass it starts from."""
    return {
        "path": str(target),
        "frames": info.frames,
        "fpsNum": info.fps_num,
        "fpsDen": info.fps_den,
    }
