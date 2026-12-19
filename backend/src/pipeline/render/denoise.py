"""ML denoise: DPIR/DRUNet blind denoise — sigma rides along as a second input plane.

Runs inside VSPipe's embedded Python."""

from __future__ import annotations

from typing import Any

import vapoursynth as vs
from color import Color, to_rgb
from inference import infer, pad, unpad
from stream_fit import MB_PER_MEGAPIXEL


def apply(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    del source
    padded, right, bottom = pad(to_rgb(clip, color))
    sigma = padded.std.BlankClip(format=vs.GRAYS, color=float(step["sigma"]) / 255.0)
    restored = infer(
        [padded, sigma], step["inference"], step["streams"], cost=MB_PER_MEGAPIXEL["denoise"]
    )
    return unpad(restored, right, bottom, (padded.width, padded.height))
