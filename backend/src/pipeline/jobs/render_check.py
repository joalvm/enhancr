"""When a render counts as done.

VSPipe feeds ffmpeg through a pipe, so a VSPipe that dies halfway looks like
short-but-fine input to ffmpeg: ffmpeg exits 0 with half the frames. The
exit code alone would call that success — as the first version of this app
did. A render is done only when both processes succeeded, every frame the
clip promised was written, and no file the leg had to write is empty.

A process that died has one cause its own log can name: VSPipe the GPU running out of
memory, ffmpeg the disk doing the same. `vspipe_failure` and `ffmpeg_failure` are what
give those causes their codes.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from ..errors import DISK_SPACE, GPU_MEMORY, PIPELINE_FAILED, BackendError

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path


def check_render(  # noqa: PLR0913, PLR0917 — stable verification signature, tested directly
    vspipe_code: int,
    ffmpeg_code: int,
    written: int | None,
    promised: int,
    files: Sequence[Path],
    *,
    out_of_memory: bool = False,
    disk_full: bool = False,
) -> None:
    """Raises unless the render is whole: every file the leg had to write is there, with bytes."""

    if vspipe_code != 0:
        raise vspipe_failure(vspipe_code, out_of_memory)

    if ffmpeg_code != 0:
        raise ffmpeg_failure(ffmpeg_code, disk_full)

    if written is None or written != promised:
        raise BackendError(
            PIPELINE_FAILED,
            f"the render is incomplete: {written or 0} of {promised} frames were written",
        )

    for file in files:
        if not _has_bytes(file):
            raise BackendError(PIPELINE_FAILED, f"ffmpeg wrote nothing to {file.name}")


def _has_bytes(file: Path) -> bool:
    return file.exists() and file.stat().st_size != 0


def vspipe_failure(code: int, out_of_memory: bool) -> BackendError:
    """The error for a VSPipe that exited badly: `gpu-memory` only if its log said so."""
    if out_of_memory:
        return BackendError(
            GPU_MEMORY, f"the GPU ran out of memory — VSPipe exited with code {code}"
        )

    return BackendError(
        PIPELINE_FAILED, f"VSPipe exited with code {code} — the cause is in the log"
    )


def ffmpeg_failure(code: int, disk_full: bool) -> BackendError:
    """The error for an ffmpeg that exited badly: `disk-space` only if its log said so."""
    if disk_full:
        return BackendError(
            DISK_SPACE, f"the disk ran out of space — ffmpeg exited with code {code}"
        )

    return BackendError(
        PIPELINE_FAILED, f"ffmpeg exited with code {code} — the cause is in the log"
    )
