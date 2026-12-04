"""When a render counts as done.

VSPipe feeds ffmpeg through a pipe, so a VSPipe that dies halfway looks like
short-but-fine input to ffmpeg: ffmpeg exits 0 with half the frames. The
exit code alone would call that success — as the first version of this app
did. A render is done only when both processes succeeded, every frame the
clip promised was written, and the file is not empty.

A VSPipe that died has one cause its own log can name — the GPU ran out of
memory — and `vspipe_failure` is what gives that cause its code.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from ..errors import GPU_MEMORY, PIPELINE_FAILED, BackendError

if TYPE_CHECKING:
    from pathlib import Path


def check_render(  # noqa: PLR0913, PLR0917 — stable verification signature, tested directly
    vspipe_code: int,
    ffmpeg_code: int,
    written: int | None,
    promised: int,
    file: Path,
    *,
    out_of_memory: bool = False,
) -> None:
    """Raises unless the render is whole."""
    if vspipe_code != 0:
        raise vspipe_failure(vspipe_code, out_of_memory)

    if ffmpeg_code != 0:
        raise BackendError(
            PIPELINE_FAILED,
            f"ffmpeg exited with code {ffmpeg_code} — the cause is in the log",
        )

    if written is None or written != promised:
        raise BackendError(
            PIPELINE_FAILED,
            f"the render is incomplete: {written or 0} of {promised} frames were written",
        )

    if not file.exists() or file.stat().st_size == 0:
        raise BackendError(PIPELINE_FAILED, "ffmpeg wrote nothing")


def vspipe_failure(code: int, out_of_memory: bool) -> BackendError:
    """The error for a VSPipe that exited badly: `gpu-memory` only if its log said so."""
    if out_of_memory:
        return BackendError(
            GPU_MEMORY, f"the GPU ran out of memory — VSPipe exited with code {code}"
        )

    return BackendError(
        PIPELINE_FAILED, f"VSPipe exited with code {code} — the cause is in the log"
    )
