"""The backend's channel as a render that is not a job is given it.

A block's or an export's render is a job's render — engines, legs, saved passes — and says the
same on the way. None of it goes out as a job's: the app knows no job with that id. It goes out
about the piece of work it is; what a person watches in a job's log stays in the backend's own
log when it is a block's, since blocks come in the hundreds and their running account is not
worth the wire.
"""

from __future__ import annotations

import sys
from dataclasses import replace
from typing import TYPE_CHECKING, Literal, TextIO

from ..protocol import Done, Log, Progress, Stage

if TYPE_CHECKING:
    from ..protocol import Event, Outlet, Response

Work = Literal["block", "export"]


def retold(of: Work, message: Response | Event) -> Response | Event:
    """The message as the app hears it: about the block or the export, never about a job."""
    match message:
        case Progress():
            return replace(message, of=of)
        case Done():
            # A file is an export's to name: the file of a block is known from its manifest.
            return replace(message, of=of, output=message.output if of == "export" else None)
        case Stage() | Log():
            return replace(message, of=of)
        case _:
            return message


class RenderChannel:
    """Tells what a block's or an export's render says the way the app hears about it."""

    def __init__(self, out: Outlet, of: Work, log: TextIO = sys.stderr) -> None:
        self._out = out
        self._of: Work = of
        self._log = log

    def send(self, message: Response | Event) -> None:
        if self._of == "block" and isinstance(message, Stage | Log):
            self._note(message)
            return

        self._out.send(retold(self._of, message))

    def _note(self, message: Stage | Log) -> None:
        text = message.label if isinstance(message, Stage) else message.line
        self._log.write(f"Block {message.job_id}: {text}\n")
        self._log.flush()
