"""Spatial denoise: neo-fft3d in the FFT domain — complements the temporal pass.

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
    block = int(step["blockSize"])

    return core.neo_fft3d.FFT3D(
        to_rgb(clip, color), sigma=float(step["sigma"]), bw=block, bh=block, bt=3
    )
