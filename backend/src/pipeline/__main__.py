"""Entry point: `python -m pipeline`.

One JSONL loop over stdio. Every stream is UTF-8: the app on the other side
speaks UTF-8, and a path with accents or CJK characters must survive the
boundary whatever the console's code page is.
"""

from __future__ import annotations

import io
import signal
import sys
import tempfile
from pathlib import Path

from .app import Backend, serve
from .jobs import execute
from .jobs.block import build_block, run_block
from .jobs.export import build_export, run_export
from .jobs.render_channel import RenderChannel
from .jobs.service import GpuClaim, JobService
from .jobs.workspaces import sweep_orphans
from .protocol import Channel
from .render.plan import build_plan


def main() -> int:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if isinstance(stream, io.TextIOWrapper):
            stream.reconfigure(encoding="utf-8")

    signal.signal(signal.SIGINT, signal.SIG_IGN)  # lifetime owned by the main process
    channel = Channel(sys.stdout)
    _sweep(Path(tempfile.gettempdir()))
    # One card: the queue's jobs, the projects' blocks and their exports never hold it together.
    claim = GpuClaim()
    jobs = JobService(channel, run=execute.run, plan=build_plan, claim=claim)
    blocks = JobService(
        RenderChannel(channel, "block"), run=run_block, plan=build_block, claim=claim
    )
    exports = JobService(
        RenderChannel(channel, "export"), run=run_export, plan=build_export, claim=claim
    )

    return serve(sys.stdin, channel, Backend(channel, jobs, blocks, exports))


def _sweep(root: Path) -> None:
    """Before the first job nothing here owns a folder; the outcome goes to stderr with the rest."""
    swept = sweep_orphans(root)

    if swept.removed > 0:
        print(
            f"Removed {swept.removed} temp folders left behind by interrupted jobs", file=sys.stderr
        )

    if swept.stuck > 0:
        print(
            f"{swept.stuck} temp folders of interrupted jobs could not be removed", file=sys.stderr
        )


if __name__ == "__main__":
    sys.exit(main())
