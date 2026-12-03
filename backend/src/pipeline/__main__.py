"""Entry point: `python -m pipeline`.

One JSONL loop over stdio. Every stream is UTF-8: the app on the other side
speaks UTF-8, and a path with accents or CJK characters must survive the
boundary whatever the console's code page is.
"""

from __future__ import annotations

import io
import signal
import sys

from .app import Backend, serve
from .jobs import execute
from .jobs.service import JobService
from .protocol import Channel
from .render.plan import build_plan


def main() -> int:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if isinstance(stream, io.TextIOWrapper):
            stream.reconfigure(encoding="utf-8")

    signal.signal(signal.SIGINT, signal.SIG_IGN)  # lifetime owned by the main process
    channel = Channel(sys.stdout)
    jobs = JobService(channel, run=execute.run, plan=build_plan)

    return serve(sys.stdin, channel, Backend(channel, jobs))


if __name__ == "__main__":
    sys.exit(main())
