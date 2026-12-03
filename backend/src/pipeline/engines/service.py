"""Engine builds on request: runs on caller's thread and streams build phases to UI."""

from __future__ import annotations

import re
from collections.abc import Callable
from pathlib import Path

from ..errors import ENGINE_FAILED, BackendError
from ..protocol import Channel, EngineProgress
from .fit import Build, build_engine_resilient

BuildReport = Callable[[Path | BackendError], None]

_PHASES = (
    ("parsing", re.compile(r"\bparsing\b", re.IGNORECASE)),
    ("building", re.compile(r"\bbuilding\b", re.IGNORECASE)),
    ("refitting", re.compile(r"\brefitting\b", re.IGNORECASE)),
)


def build(  # noqa: PLR0913, PLR0917 — matches Backend.Build callback protocol
    onnx: Path, model_id: str, build_id: str, channel: Channel, report: BuildReport
) -> None:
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
