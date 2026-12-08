"""Where a clip's visible part lands on the canvas. Runs inside VSPipe.

The chain is finished by the time this runs — what comes in is the medium itself or the master
its blocks left — so zooming or moving a clip costs this pass and nothing more. Only what shows
of the clip is scaled, and to whole pixels of the canvas; the rest of the canvas stays black.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import vapoursynth as vs
from color import Color, to_yuv

if TYPE_CHECKING:
    from timeline import Piece, Size

# A piece may start on an odd column and be scaled to any size: the work is done with chroma at
# every pixel and 16 bits, and brought down to the medium's own layout once, at the end.
# `vs.YUV444P16` is the preset's id, which is what the resizers and `BlankClip` take.
WORK = vs.YUV444P16
# Black as the chain writes it: limited range, 16-bit. Left to its default, a 16-bit YUV clip
# would be painted with luma 0 — blacker than black, and crushed by any player.
BLACK = (16 << 8, 128 << 8, 128 << 8)


def place(clip: vs.VideoNode, piece: Piece | None, canvas: Size) -> vs.VideoNode:
    """The clip painted on a black canvas of `canvas`'s size, as long as the clip is. A clip that
    shows nothing there leaves it black."""
    if piece is None:
        return clip.std.BlankClip(
            width=canvas.width, height=canvas.height, format=WORK, color=BLACK
        )

    work = to_yuv(clip, WORK, Color.of(clip))
    shown = work.std.CropAbs(
        piece.cut.right - piece.cut.left,
        piece.cut.bottom - piece.cut.top,
        piece.cut.left,
        piece.cut.top,
    )
    scaled = (
        shown
        if (shown.width, shown.height) == (piece.made.width, piece.made.height)
        else shown.resize.Lanczos(piece.made.width, piece.made.height)
    )
    width = piece.painted.right - piece.painted.left
    height = piece.painted.bottom - piece.painted.top
    painted = scaled.std.CropAbs(width, height, piece.kept[0], piece.kept[1])

    return painted.std.AddBorders(
        left=piece.painted.left,
        right=canvas.width - width - piece.painted.left,
        top=piece.painted.top,
        bottom=canvas.height - height - piece.painted.top,
        color=BLACK,
    )
