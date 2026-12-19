"""Helpers for the tests that run the contracts' fixed cases on the Python side."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

# The fixed cases both languages run: the very file the contracts' tests read.
CASES = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "contracts"
    / "tests"
    / "fixtures"
    / "timeline-cases.json"
)


def fixed(section: str) -> list[dict[str, Any]]:
    """One section of the fixed cases, each with its `name`."""
    return json.loads(CASES.read_text(encoding="utf-8"))[section]
