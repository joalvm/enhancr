"""Color as the source declares it.

Every conversion uses the file's own tags instead of assuming BT.709 — an
untagged SD file is BT.601 by convention, anything else untagged is BT.709.
Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

import vapoursynth as vs

# VapourSynth `_Matrix` values → the names its resizers take.
_MATRICES = {
    1: "709",
    4: "fcc",
    5: "470bg",
    6: "170m",
    7: "240",
    8: "ypaden",
    9: "2020nonlinear",
    10: "2020linear",
    12: "chromacl",
    13: "chromancl",
}

_SD_MAX_HEIGHT = 720


class Color:
    """The matrix to convert with, decided once from the source."""

    def __init__(self, matrix: int | None, height: int) -> None:
        found = _MATRICES.get(matrix) if matrix is not None else None

        if found is not None:
            self.matrix = found
        elif height < _SD_MAX_HEIGHT:
            self.matrix = "170m"
        else:
            self.matrix = "709"

    @classmethod
    def of(cls, clip: vs.VideoNode) -> "Color":
        props = clip.get_frame(0).props
        return cls(props.get("_Matrix"), clip.height)


def to_rgb(clip: vs.VideoNode, color: Color) -> vs.VideoNode:
    """RGBS — 32-bit float, the only format the inference plugins accept."""
    if clip.format.id == vs.RGBS:
        return clip

    if clip.format.color_family == vs.RGB:
        return clip.resize.Bicubic(format=vs.RGBS)

    return clip.resize.Bicubic(format=vs.RGBS, matrix_in_s=color.matrix)


def to_yuv(clip: vs.VideoNode, format_id: int, color: Color) -> vs.VideoNode:
    if clip.format.id == format_id:
        return clip

    if clip.format.color_family == vs.YUV:
        return clip.resize.Bicubic(format=format_id)

    return clip.resize.Bicubic(format=format_id, matrix_s=color.matrix)
