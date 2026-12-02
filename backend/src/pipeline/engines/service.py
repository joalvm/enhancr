"""Engine builds on request: the build runs on the caller's thread and its phases reach the UI as events."""

from __future__ import annotations

import re
from collections.abc import Callable
from pathlib import Path

from ..errors import ENGINE_FAILED, BackendError
from ..protocol import Channel, EngineProgress
from .fit import Build, build_engine_resilient

BuildReport = Callable[[Path | BackendError], None]

# The builder's own wording decides the phase; anything else is just output.
_PHASES = (
    ("parsing", re.compile(r"\bparsing\b", re.IGNORECASE)),
    ("building", re.compile(r"\bbuilding\b", re.IGNORECASE)),
    ("refitting", re.compile(r"\brefitting\b", re.IGNORECASE)),
)


def build(onnx: Path, model_id: str, build_id: str, channel: Channel, report: BuildReport) -> None:
    phase: str | None = None

    def on_output(line: str) -> None:
        nonlocal phase
        found = _phase_of(line)
        if found is not None and found != phase:
            phase = found
            channel.send(EngineProgress(build_id, found))

    try:
        engine = build_engine_resilient(Build(onnx=onnx, model_id=model_id, on_output=on_output))
    except BackendError as error:
        report(error)
        return
    except Exception as error:
        report(BackendError(ENGINE_FAILED, str(error)))
        return

    channel.send(EngineProgress(build_id, "done"))
    report(engine)


def _phase_of(line: str) -> str | None:
    for phase, marker in _PHASES:
        if marker.search(line):
            return phase

    return None
