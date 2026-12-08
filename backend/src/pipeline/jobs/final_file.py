"""The file a finished piece of work leaves: where it lands and how ffmpeg is run into it.

The rules are the job queue's, and an export follows the same ones: the file is named after the
video it came from, never over an older one, and a run of ffmpeg that wrote nothing or complained
is a failure that names its last word.
"""

from __future__ import annotations

import subprocess
from typing import TYPE_CHECKING

from .. import runtime
from ..errors import PIPELINE_FAILED, BackendError

if TYPE_CHECKING:
    from pathlib import Path

NAME_SUFFIX = "_enhancr"
MAX_NAME_TRIES = 1000


def target(directory: Path, video: str, container: str) -> Path:
    """Where the file lands: under the name of the video it came from, in the folder asked, never
    over an older one."""
    try:
        directory.mkdir(parents=True, exist_ok=True)
    except OSError as error:
        raise BackendError(
            PIPELINE_FAILED, f"cannot write to the output folder {directory}: {error}"
        ) from error

    stem = video + NAME_SUFFIX

    for attempt in range(MAX_NAME_TRIES):
        candidate = directory / f"{stem}{'' if attempt == 0 else f'-{attempt + 1}'}.{container}"

        if not candidate.exists():
            return candidate

    raise BackendError(PIPELINE_FAILED, f"too many files already named {stem} in {directory}")


def write(args: list[str], into: Path, failure: str) -> None:
    """Runs ffmpeg into `into`; a failure names its last complaint."""
    result = subprocess.run(
        [str(runtime.ffmpeg_path()), "-y", "-loglevel", "error", *args, str(into)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=runtime.engine_env(),
        check=False,
    )

    if result.returncode != 0 or not into.exists():
        reason = result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "no output"
        raise BackendError(PIPELINE_FAILED, f"{failure} — {reason}")
