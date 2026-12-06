"""A child process tests can keep up for as long as they need one alive."""

from __future__ import annotations

import subprocess
import sys


def blocked_python() -> subprocess.Popen[bytes]:
    """A Python that waits on its input: up until the pipe closes or it is killed."""
    return subprocess.Popen(
        [sys.executable, "-I", "-c", "import sys; sys.stdin.readline()"],
        stdin=subprocess.PIPE,
    )
