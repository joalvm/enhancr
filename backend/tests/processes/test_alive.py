"""Asking whether a process is up must never be what ends it."""

from __future__ import annotations

import subprocess
import sys

from pipeline.processes.alive import running
from support.process import blocked_python


def test_a_live_process_is_running() -> None:
    with blocked_python() as process:
        try:
            assert running(process.pid) is True
        finally:
            process.kill()


def test_a_finished_process_is_not_running() -> None:
    process = subprocess.Popen([sys.executable, "-I", "-c", "pass"])
    process.wait()

    assert running(process.pid) is False


def test_an_id_no_process_can_hold_is_not_running() -> None:
    assert running(999_999_997) is False  # Windows hands out ids in multiples of four
