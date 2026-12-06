"""The folder a job works in, and what happens to the folders of jobs that died.

A backend that is killed — the app forced closed, the process crashed — leaves its folder in the
temp dir, and with the passes a chain saves it can hold gigabytes. So every folder names the
process that opened it, and a backend that is starting takes the folders whose process is gone.
"""

from __future__ import annotations

import os
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from ..processes.alive import running

if TYPE_CHECKING:
    from collections.abc import Callable

PREFIX = "enhancr-"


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


def _owner(name: str) -> int | None:
    """The process a folder's name says opened it; None when it names none."""
    digits = name.removeprefix(PREFIX).partition("-")[0]

    return int(digits) if digits.isdecimal() else None
