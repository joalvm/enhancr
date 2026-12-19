"""How a medium is cut into blocks, and what each one takes around its own. Pure.

The mirror of `packages/contracts/src/blocks.ts`: main parts a medium with one side and the
backend with the other, and both are held to the same fixed cases. What only the backend needs
is here too: the frames a block takes besides its own, so the models that look at more than one
frame find their neighbours — and lose them again when the block is written.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Sequence

BLOCK_SECONDS = (2, 4, 8, 16, 30)
HANDLE_FRAMES = 2


@dataclass(frozen=True, slots=True)
class BlockRange:
    """A block's own frames of the medium, `[start, end)`, and how many it takes on each side."""

    start: int
    end: int
    before: int
    after: int


def layout(frames: int, fps_num: int, fps_den: int) -> list[int]:
    """Where each block of a medium starts, and where the last one ends: block `i` is
    `[bounds[i], bounds[i + 1])`."""
    bounds = [0]
    start = 0
    index = 0

    while start < frames:
        seconds = BLOCK_SECONDS[min(index, len(BLOCK_SECONDS) - 1)]
        start = min(frames, start + _frames_in(seconds, fps_num, fps_den))
        bounds.append(start)
        index += 1

    return bounds


def blocks_between(bounds: Sequence[int], start: int, end: int) -> list[int]:
    """Indices of the blocks a stretch `[start, end)` of the medium touches, in order."""
    if end <= start:
        return []

    return [
        index - 1
        for index in range(1, len(bounds))
        if bounds[index - 1] < end and bounds[index] > start
    ]


def range_of(bounds: Sequence[int], index: int) -> BlockRange:
    """What the block `index` of a medium takes: its own frames, and up to `HANDLE_FRAMES` on
    each side of them — fewer where the medium begins or ends."""
    start, end = bounds[index], bounds[index + 1]

    return BlockRange(
        start=start,
        end=end,
        before=min(HANDLE_FRAMES, start),
        after=min(HANDLE_FRAMES, bounds[-1] - end),
    )


def _frames_in(seconds: int, fps_num: int, fps_den: int) -> int:
    """Whole frames in `seconds` at the rate, to the nearest frame — in exact arithmetic."""
    return (2 * seconds * fps_num + fps_den) // (2 * fps_den)
