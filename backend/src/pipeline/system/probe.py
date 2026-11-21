"""ffprobe wrapper: one JSON read per video for the builder preview."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

from ..runtime import ffprobe_path


class ProbeError(RuntimeError):
    """Raised when the file has no readable video stream."""


def probe_video(path: str) -> dict:
    exe = ffprobe_path()
    if not exe.exists():
        raise ProbeError(f"ffprobe not found at {exe}")
    result = subprocess.run(
        [
            str(exe),
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,r_frame_rate,codec_name,duration:format=duration,size",
            "-of",
            "json",
            path,
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=True,
    )
    data = json.loads(result.stdout)
    streams = data.get("streams") or []
    if not streams:
        raise ProbeError(f"No video stream in {path}")
    stream = streams[0]
    fmt = data.get("format") or {}

    # r_frame_rate arrives as a fraction ("30000/1001"); parse it defensively.
    fps = None
    num, _, den = str(stream.get("r_frame_rate") or "").partition("/")
    if num.isdigit() and den.isdigit() and int(den) > 0:
        fps = round(int(num) / int(den), 3)

    duration = _first_float(fmt.get("duration"), stream.get("duration"))
    size = fmt.get("size")
    return {
        "path": str(Path(path).resolve()),
        "width": int(stream["width"]),
        "height": int(stream["height"]),
        "fps": fps,
        "durationSeconds": round(duration, 3) if duration is not None else None,
        "codec": stream.get("codec_name"),
        "sizeBytes": int(size) if size is not None else None,
    }


def _first_float(*values: object) -> float | None:
    for value in values:
        try:
            return float(value)  # type: ignore[arg-type]
        except (TypeError, ValueError):
            continue
    return None
