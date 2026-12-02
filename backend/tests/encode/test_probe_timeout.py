"""A hardware encoder that is asked and never answers is taken as unusable — the job goes on in software."""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any

from pipeline.encode import encoders


def test_a_probe_that_never_answers_is_not_capable_and_is_asked_once(monkeypatch) -> None:
    asked: list[Any] = []

    def never_answers(*args: Any, **kwargs: Any) -> subprocess.CompletedProcess[bytes]:
        asked.append(args)

        raise subprocess.TimeoutExpired(["ffmpeg"], encoders.PROBE_TIMEOUT_SECONDS)

    monkeypatch.setattr(encoders.subprocess, "run", never_answers)

    # A size no other test probes, so the answer kept here is this test's own.
    assert not encoders.works(Path("ffmpeg"), "hevc_nvenc", 1234, 567, "yuv420p")
    assert not encoders.works(Path("ffmpeg"), "hevc_nvenc", 1234, 567, "yuv420p")
    assert len(asked) == 1
