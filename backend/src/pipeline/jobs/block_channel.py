"""The backend's channel as a block's render is given it.

A block's render is a job's render — engines, legs, saved passes — and says the same on the way.
What a person watches in a job's log goes to the backend's own log instead: blocks come in the
hundreds, and their running account is not worth the wire. What the app acts on goes out about
the block: how far it is, and how it ended.
"""

from __future__ import annotations

import sys
from typing import TextIO

from ..protocol import BlockDone, BlockProgress, Done, Event, Log, Outlet, Progress, Response, Stage


class BlockChannel:
    """Tells what a block's render says the way the app hears about blocks."""

    def __init__(self, out: Outlet, log: TextIO = sys.stderr) -> None:
        self._out = out
        self._log = log

    def send(self, message: Response | Event) -> None:
        match message:
            case Progress():
                self._out.send(
                    BlockProgress(
                        message.job_id,
                        message.frame,
                        message.total_frames,
                        message.fps,
                        message.eta_seconds,
                    )
                )
            case Done():
                self._out.send(BlockDone(message.job_id, message.ok, message.error))
            case Log():
                self._note(message.job_id, message.line)
            case Stage():
                self._note(message.job_id, message.label)
            case _:
                self._out.send(message)

    def _note(self, block_id: str, text: str) -> None:
        self._log.write(f"Block {block_id}: {text}\n")
        self._log.flush()
