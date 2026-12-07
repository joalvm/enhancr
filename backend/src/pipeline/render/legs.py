"""Where the chain is cut so that one model runs on the card at a time — from sizes alone.

A leg is what one VSPipe runs: a model and the cheap steps that follow it. All but the last are
saved to disk without loss; the next one reads that pass instead of holding every model open at
once.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from .sizing import Size, asked

if TYPE_CHECKING:
    from collections.abc import Sequence


@dataclass(frozen=True, slots=True)
class Leg:
    """A stretch of the chain run as one VSPipe; saved when the next one reads it from disk."""

    steps: list[dict[str, Any]]
    saved: bool

    @property
    def multiplier(self) -> int:
        """How many frames the leg writes for each it is given: interpolation multiplies them."""
        return frames_per_frame(self.steps)


def frames_per_frame(steps: Sequence[dict[str, Any]]) -> int:
    """How many frames a chain writes for each it is given: one, times every interpolation."""
    return math.prod(int(step["multiplier"]) for step in steps if step["kind"] == "interpolate")


def split(steps: Sequence[dict[str, Any]], width: int, height: int) -> list[Leg]:
    """The chain in legs, each starting where a model runs.

    What is cheap before the first model goes with it, and so does what follows a model until the
    next one. An upscale that takes two passes is two legs: the first runs one pass, and the second
    repeats the step from the pass it saved — from there it is a single pass."""
    legs: list[list[dict[str, Any]]] = [[]]
    model = False  # whether the leg being filled already has its model
    size: Size = (width, height)

    for step in steps:
        runs = _runs(step, size)

        if runs == 2:
            legs[-1].append({**step, "passes": 1})
            legs.append([dict(step)])
        else:
            if runs and model:
                legs.append([])
            legs[-1].append(dict(step))

        model = bool(runs) or model  # the leg being filled has its model from the first one on
        size = _after(step, size)

    return [Leg(leg, index < len(legs) - 1) for index, leg in enumerate(legs)]


def _runs(step: dict[str, Any], size: Size) -> int:
    """How many times in a row the step puts a model on the card; 0 when it never does."""
    kind = step["kind"]

    if kind == "upscale":
        scale = int(step["inference"].get("scale") or 1)

        return len(asked(*size, scale, step.get("target"))) or 1

    if kind == "interpolate":
        return 1

    if kind == "restore":
        return int(bool(step["denoise"]["enabled"] or step["faces"]["enabled"]))

    return 0


def _after(step: dict[str, Any], size: Size) -> Size:
    """The picture once the step is done with it."""
    if step["kind"] != "upscale":
        return size

    scale = int(step["inference"].get("scale") or 1)
    stages = asked(*size, scale, step.get("target"))

    return stages[-1] if stages else (size[0] * scale, size[1] * scale)
