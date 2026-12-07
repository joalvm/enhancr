"""The legs a plan's chain runs as, judged at its video's own size."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from ..render.legs import Leg, split
from ..system import probe


def legs_of(plan: dict[str, Any]) -> list[Leg]:
    """Where the plan's chain is cut: one model on the card at a time, and what each needs
    judged from the frames it will see."""
    video = probe.describe(probe.read(Path(plan["source"])))

    return split(plan["steps"], video["width"], video["height"])
