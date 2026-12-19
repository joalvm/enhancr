"""Helpers for the tests that run the contracts' fixed cases on the Python side."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

# The fixed cases both languages run: the very file the contracts' tests read.
FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "tests" / "fixtures"


def fixed(section: str) -> list[dict[str, Any]]:
    """One section of the fixed timeline cases, each with its `name`."""
    return json.loads((FIXTURES / "timeline-cases.json").read_text(encoding="utf-8"))[section]


def fixed_order() -> list[str]:
    """The eight enhancement classes in the order the contract pins, as its tests read them."""
    cases = json.loads((FIXTURES / "option-order-cases.json").read_text(encoding="utf-8"))
    return cases["optionOrder"]
