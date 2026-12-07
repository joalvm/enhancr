"""The folder a job works in, and what happens to the folder of a job that ended or died.

A backend that is killed — the app forced closed, the process crashed — leaves its folder in the
temp dir, and with the passes a chain saves it can hold gigabytes. So every folder names the
process that opened it, and a backend that is starting takes the folders whose process is gone.
"""

from __future__ import annotations

import os
import shutil
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from ..processes.alive import running
from ..protocol import Log, Outlet

if TYPE_CHECKING:
    from collections.abc import Callable

PREFIX = "enhancr-"
DISCARD_TRIES = 10
DISCARD_WAIT_SECONDS = 0.1


@dataclass(frozen=True, slots=True)
class Swept:
    """What a sweep took, and what it could not: still held, so tried again on the next start."""

    removed: int
    stuck: int


def open_workspace() -> Path:
    """A new, empty folder for one job, named after the process that owns it."""
    return Path(tempfile.mkdtemp(prefix=f"{PREFIX}{os.getpid()}-"))


def sweep(root: Path, alive: Callable[[int], bool]) -> Swept:
    """Takes the job folders under `root` whose process is not alive.

    A folder that names no process — from before folders did — stays: nobody can say it is unused.
    """
    removed = 0
    stuck = 0

    for folder in root.glob(f"{PREFIX}*"):
        if not folder.is_dir():
            continue

        owner = _owner(folder.name)

        if owner is None or alive(owner):
            continue

        try:
            shutil.rmtree(folder)
        except OSError:
            stuck += 1
            continue

        removed += 1

    return Swept(removed, stuck)


def sweep_orphans(root: Path) -> Swept:
    """The sweep for a backend that is starting, before its first job.

    A folder under this backend's own id is not its own: it came from a dead backend whose id the
    system handed on to this one.
    """
    return sweep(root, lambda pid: pid != os.getpid() and running(pid))


def discard(workspace: Path, job_id: str, channel: Outlet) -> None:
    """Removes the work's temp folder, retrying briefly while Windows releases handles."""
    for _ in range(DISCARD_TRIES):
        try:
            shutil.rmtree(workspace)
            return
        except OSError:
            time.sleep(DISCARD_WAIT_SECONDS)

    channel.send(Log(job_id, f"The temporary folder could not be removed: {workspace}"))


def _owner(name: str) -> int | None:
    """The process a folder's name says opened it; None when it names none."""
    digits = name.removeprefix(PREFIX).partition("-")[0]

    return int(digits) if digits.isdecimal() else None
