"""The progress of the whole job, from what each of its legs reports. Pure.

VSPipe counts the frames of the leg it is running; this turns them into frames of the file that
comes out, so the count never steps back between legs and a single leg counts as it always did.
"""

from __future__ import annotations

from dataclasses import dataclass
from itertools import accumulate
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Sequence


@dataclass(frozen=True, slots=True)
class Standing:
    """Where the job is, in frames of the file that comes out."""

    frame: int
    total: int
    fps: float | None
    eta_seconds: float | None


class Tally:
    """Each leg weighs as the frames it writes: one that interpolates ×2 writes twice as many."""

    def __init__(self, multipliers: Sequence[int]) -> None:
        # What each leg writes per frame of the video — its share of the work — and the whole work.
        self._weights = list(accumulate(multipliers, func=_times, initial=1))[1:]
        self._work = sum(self._weights)
        self._before = 0  # the work done before the leg that is running
        self._weight = 1
        self._frames = 0  # the frames the leg announced

    def opened(self, index: int, frames: int) -> None:
        """Leg `index` announced that it writes `frames` frames."""
        self._before = sum(self._weights[:index])
        self._weight = self._weights[index]
        self._frames = frames

    def standing(self, frame: int, fps: float | None) -> Standing:
        """The job's standing while the leg that runs has written `frame` of its frames."""
        source = self._frames // self._weight  # the frames of the video the job started from
        last = self._weights[-1]

        # The estimate covers the legs still to come, at the speed of the one running.
        left = None if not fps else ((self._work - self._before) * source - frame) / fps

        return Standing(
            frame=(self._before * source + frame) * last // self._work,
            total=source * last,
            fps=fps,
            eta_seconds=left,
        )


def _times(a: int, b: int) -> int:
    return a * b
