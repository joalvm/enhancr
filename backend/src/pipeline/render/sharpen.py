"""Sharpen: AMD FidelityFX CAS via akarin.Expr — contrast-adaptive, halo-free.

Runs inside VSPipe's embedded Python."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from color import Color, to_rgb
from vapoursynth import core

if TYPE_CHECKING:
    import vapoursynth as vs

# AMD FidelityFX CAS per plane: soft min/max over cross + diagonals.
_CAS = (
    "x[-1,-1]:c a! x[0,-1]:c b! x[1,-1]:c c! x[-1,0]:c d! x e! "
    "x[1,0]:c f! x[-1,1]:c g! x[0,1]:c h! x[1,1]:c i!\n"
    "d@ f@ min e@ min b@ min h@ min mn1! mn1@ a@ min c@ min g@ min i@ min mn2! mn1@ mn2@ + mn!\n"
    "d@ f@ max e@ max b@ max h@ max mx1! mx1@ a@ max c@ max g@ max i@ max mx2! mx1@ mx2@ + mx!\n"
    "mn@ 2 mx@ - min mx@ / 0 max 1 min sqrt {peak} * w! 1 4 w@ * 1 + / rw!\n"
    "w@ b@ * w@ d@ * + w@ f@ * + w@ h@ * + e@ + rw@ * 0 max 1 min"
)


def apply(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    del source
    strength = min(max(float(step["strength"]), 0.0), 1.0)
    peak = -1.0 / (8.0 - 3.0 * strength)

    return core.akarin.Expr(to_rgb(clip, color), _CAS.replace("{peak}", f"{peak:.6f}"))
