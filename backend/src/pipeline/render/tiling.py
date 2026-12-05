"""Which tiles a frame needs before inference — decided from sizes alone.

vs-mlrt takes `tilesize` as [width, height] that includes the overlap, and
`overlap` as [x, y] pixels shared by neighbouring tiles so their borders
leave no seam (the official wrapper's convention).
"""

from __future__ import annotations

# Every inference pads to this grid: engine profiles start at 64 and
# RIFE 4.26's 4-level pyramid needs multiples of 64, so a tile is a whole number of them.
ALIGN = 64

# A tile's output side never exceeds this, whatever the frame: a 4× model on
# a 4K frame would otherwise ask for a 16K buffer per stream.
OUTPUT_TILE = 2048

# Input pixels shared by neighbouring tiles — wider than the receptive field
# of the upscale and denoise models shipped with the app.
OVERLAP = 32


def tile_for(  # noqa: PLR0913 — keyword-only constraints keep tiling policy explicit
    width: int,
    height: int,
    *,
    ceiling: tuple[int, int] | None = None,
    scale: int = 1,
    output_cap: int | None = None,
    requested: tuple[int, int] | None = None,
) -> tuple[list[int], list[int]] | None:
    """([tile width, tile height], [overlap x, overlap y]), or None to run the frame whole.

    `ceiling` is the largest (height, width) the engine's profile accepts;
    `output_cap` bounds a tile's output side after the model scales it;
    `requested` is a size the user chose, narrowed to what the engine allows."""
    limit_w = width if ceiling is None else min(width, ceiling[1])
    limit_h = height if ceiling is None else min(height, ceiling[0])

    if output_cap is not None:
        limit_w = min(limit_w, max(ALIGN, output_cap // scale))
        limit_h = min(limit_h, max(ALIGN, output_cap // scale))

    if requested is not None:
        tile_w = width if requested[0] >= width else _align_down(min(requested[0], limit_w))
        tile_h = height if requested[1] >= height else _align_down(min(requested[1], limit_h))
    else:
        # An axis that already fits is never split — only what overflows is.
        tile_w = width if width <= limit_w else _align_down(limit_w)
        tile_h = height if height <= limit_h else _align_down(limit_h)

    if tile_w >= width and tile_h >= height:
        return None

    overlap_x = min(OVERLAP, tile_w // 4) if tile_w < width else 0
    overlap_y = min(OVERLAP, tile_h // 4) if tile_h < height else 0

    return [tile_w, tile_h], [overlap_x, overlap_y]


def tiles_across(length: int, tile: int, overlap: int) -> int:
    """How many tiles of `tile` pixels, sharing `overlap` with their neighbours, cover one side."""
    if tile >= length:
        return 1

    strides = length - tile
    reach = tile - overlap

    return strides // reach + 1 + (strides % reach > 0)


def tile_line(width: int, height: int, tile: list[int], overlap: list[int]) -> str:
    """The tiling in one line, for the job log."""
    columns = tiles_across(width, tile[0], overlap[0])
    rows = tiles_across(height, tile[1], overlap[1])
    shared = overlap[0] if columns > 1 else overlap[1]

    return (
        f"Tiling {width}×{height} · {tile[0]}×{tile[1]} · {shared} px overlap · {columns} × {rows}"
    )


def pad_for(width: int, height: int) -> tuple[int, int]:
    """(right, bottom) pixels to add so both sides sit on the inference grid."""
    right = -width % ALIGN
    bottom = -height % ALIGN

    if width + right < ALIGN:
        right = ALIGN - width

    if height + bottom < ALIGN:
        bottom = ALIGN - height

    return right, bottom


def _align_down(value: int) -> int:
    return max(ALIGN, value // ALIGN * ALIGN)
