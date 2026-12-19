"""Grain: AddGrain — re-introduces film grain, 8-bit-style sigma.

Runs inside VSPipe's embedded Python."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from color import Color, to_rgb
from vapoursynth import core

if TYPE_CHECKING:
    import vapoursynth as vs


def apply(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    del source

    return core.grain.Add(
        to_rgb(clip, color), var=float(step["strength"]) ** 2, seed=int(step["seed"])
    )
