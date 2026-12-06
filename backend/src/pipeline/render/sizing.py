"""A picture at a standard size, and the passes a model needs to take it there — from sizes alone.

The contract lists the sizes; this mirrors it for the backend, which never sees the interface.
"""

from __future__ import annotations

# The short sides a picture can be asked to end with: 720p, 1080p, 2K and 4K.
OUTPUT_SIZES = (720, 1080, 1440, 2160)

# How far the model's own factor may fall short of a size and still be trusted to reach it in one
# go, so a few pixels never cost a second pass.
PASS_SLACK = 1.05

# The largest short side a picture ends with: the contract caps the output at 4K.
LARGEST = OUTPUT_SIZES[-1]

Size = tuple[int, int]


def target_size(width: int, height: int, short_side: int) -> Size:
    """The picture with that short side: the same shape, both sides even."""
    short, long = min(width, height), max(width, height)
    scaled = 2 * round(long * short_side / short / 2)

    return (scaled, short_side) if width >= height else (short_side, scaled)


def asked(width: int, height: int, scale: int, short_side: int | None) -> list[Size]:
    """The size after each model run: by the size asked for, or by the model alone, never past 4K.

    A step saved before sizes existed names none. The model alone then, unless that passes 4K —
    and then one pass, brought back down to it."""
    if short_side is not None:
        return route(width, height, scale, short_side)

    if min(width, height) * scale <= LARGEST:
        return []

    return route(width, height, scale, LARGEST)


def route(width: int, height: int, scale: int, short_side: int) -> list[Size]:
    """The size after each stage: one or two model passes, the last of them fitted to the size."""
    target = target_size(width, height, short_side)
    reaches = min(width, height) * scale * PASS_SLACK

    # A model that enlarges nothing gains nothing from a second pass.
    if scale == 1 or reaches >= short_side:
        return [target]

    between = 2 * round(short_side / scale / 2)

    return [target_size(width, height, between), target]


def said(width: int, height: int, scale: int, sizes: list[Size]) -> str:
    """The route in one line, for the job log."""
    target = sizes[-1]
    fed = (width, height) if len(sizes) == 1 else sizes[0]
    line = f"Upscale to {target[0]}×{target[1]} · ×{scale} {'once' if len(sizes) == 1 else 'twice'}"

    if len(sizes) == 2:
        line += f", via {fed[0]}×{fed[1]}"

    if (fed[0] * scale, fed[1] * scale) != target:
        line += ", then resized"

    return line
