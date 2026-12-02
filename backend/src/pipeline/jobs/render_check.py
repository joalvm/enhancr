"""When a render counts as done.

VSPipe feeds ffmpeg through a pipe, so a VSPipe that dies halfway looks like
a short-but-fine input to ffmpeg: ffmpeg exits 0 with half the frames. The
exit code alone would call that success — as the first version of this app
did. A render is done only when both processes succeeded, every frame the
clip promised was written, and the file is not empty.
"""

from __future__ import annotations

from pathlib import Path

from ..errors import PIPELINE_FAILED, BackendError


def check_render(
    vspipe_code: int, ffmpeg_code: int, written: int | None, promised: int, file: Path
) -> None:
    """Raises unless the render is whole."""
    if vspipe_code != 0:
        raise BackendError(
            PIPELINE_FAILED,
            f"VSPipe exited with code {vspipe_code} — the cause is in the log",
        )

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
