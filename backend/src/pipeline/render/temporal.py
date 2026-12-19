"""Temporal denoise: neo-mv motion-compensated Degrain1 — true temporal smoothing.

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
    block = int(step["blockSize"])
    yuv = to_yuv(to_rgb(clip, color), vs.YUV420P8, color)
    enlarged = core.neo_mv.Super(yuv, blksize=block, overlap=max(2, block // 4), pad=32, pel=1)
    vectors = core.neo_mv.AnalyseMany(enlarged, radius=1)
    return to_rgb(core.neo_mv.Degrain1(yuv, enlarged, vectors, thsad=int(step["thsad"])), color)
