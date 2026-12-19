"""Deband: neo-f3kdb on YUV444P16 — removes banded gradients, anime's classic pass.

Runs inside VSPipe's embedded Python."""

from __future__ import annotations

from typing import Any

import vapoursynth as vs
from color import Color, to_rgb, to_yuv
from vapoursynth import core


def apply(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    del source
    work = to_yuv(to_rgb(clip, color), vs.YUV444P16, color)
    debanded = core.neo_f3kdb.Deband(
        work,
        range=int(step["range"]),
        y=int(step["y"]),
        cb=int(step["cb"]),
        cr=int(step["cr"]),
        grainy=0,
        grainc=0,
        scale=True,
    )
    return to_rgb(debanded, color)
