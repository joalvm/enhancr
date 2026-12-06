"""Whether a pass being saved still fits on the disk — from ffmpeg's own account of it.

A pass is written without loss, so it is many times the size of the file that comes out. ffmpeg
only complains once the disk is full; this says it earlier, from the frames it has taken and the
bytes it has written, so the job stops after a dozen frames instead of dying halfway. Both come
from the account ffmpeg keeps (`-progress`), where they never disagree with each other.
`shortfall` is the judgment; everything it stands on is pure.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    from collections.abc import Callable
    from pathlib import Path

MEBIBYTE = 1024 * 1024

# What ffmpeg says in its log when the disk has no room left, in either wording it uses.
MARKS = ("no space left on device", "not enough space")

# Fewer frames than this say more about one shot than about the video.
MIN_FRAMES = 12

# How often the pass is measured against the room the disk has.
CHECK_SECONDS = 1.0

# ffmpeg writes its account in blocks that end in `progress=`; only a whole block is read, and
# only the last few: the file grows for as long as the pass does.
TAIL = 2048


class Usage(Protocol):
    """What anyone asking the disk about its room is answered: the bytes nobody uses yet."""

    @property
    def free(self) -> int: ...


@dataclass(frozen=True, slots=True)
class SavedPass:
    """A pass written to disk for the leg that follows, and what tells whether it will fit.

    ffmpeg keeps an account in `account` of the frames it takes and the bytes it writes; `free`
    says how much room the disk they go to has."""

    account: Path
    free: Callable[[Path], Usage]


class DiskWatch:
    """Reads ffmpeg's log as it arrives and remembers whether it complained about the disk."""

    def __init__(self) -> None:
        self.full = False

    def feed(self, line: str) -> None:
        said = line.lower()

        if not self.full and any(mark in said for mark in MARKS):
            self.full = True


def taken(account: Path) -> tuple[int, int] | None:
    """The frames ffmpeg has taken and the bytes it has written, as the last account it finished
    writing says; `None` while there is none. Its account is what tells the rhythm: VSPipe's
    frame counter and the size Windows reports for a file being written each lag their own way."""
    try:
        with account.open("rb") as kept:
            kept.seek(max(0, account.stat().st_size - TAIL))
            said = kept.read().decode("ascii", errors="replace")
    except OSError:
        return None

    blocks = said.split("progress=")
    whole = [index for index, block in enumerate(blocks) if block.startswith(("continue", "end"))]
    if not whole or whole[-1] == 0:
        return None  # nothing written yet, or the first block is still being written

    fields = dict(line.split("=", 1) for line in blocks[whole[-1] - 1].splitlines() if "=" in line)
    if "frame" not in fields or "total_size" not in fields:
        return None  # the block began before the tail: it is not whole after all

    return int(fields["frame"]), int(fields["total_size"])


def projected(written: int, frame: int, total: int) -> int | None:
    """The bytes the pass will take once it is done, if its frames keep the size they have;
    `None` while there are too few of them to tell, and once they are all written."""
    if frame < MIN_FRAMES or frame >= total:
        return None

    return written * total // frame


def overflows(projected: int, written: int, free: int) -> bool:
    """Whether what the pass still has to write is more than the disk has left."""
    return projected - written > free


def said(projected: int, written: int, free: int) -> str:
    """The verdict in one line, with its two figures, for the job log."""
    left = (projected - written) // MEBIBYTE

    return f"the pass still needs about {left:,} MB and the disk has {free // MEBIBYTE:,} MB left"


def shortfall(saved: SavedPass, total: int) -> str | None:
    """Why the pass — `total` frames in all — will not fit on the disk; `None` while it fits,
    while it is too young to tell, or while its account or the disk cannot be asked."""
    counted = taken(saved.account)
    if counted is None:
        return None

    try:
        left = saved.free(saved.account.parent).free
    except OSError:  # a disk that cannot be asked is not judged
        return None

    frame, written = counted
    guess = projected(written, frame, total)

    if guess is None or not overflows(guess, written, left):
        return None

    return said(guess, written, left)
