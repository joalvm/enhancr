"""Shared test setup: the backend runs against the real runtime when it is installed."""

from __future__ import annotations

import os
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
RUNTIME = REPO / "runtime"

# Tests never touch a runtime outside the repo's own.
os.environ["ENHANCR_HOME"] = str(RUNTIME)

requires_runtime = pytest.mark.skipif(
    not (RUNTIME / "vs-portable" / "VSPipe.exe").exists(),
    reason="runtime/ is not installed — integration tests need VSPipe, ffmpeg and the plugins",
)
