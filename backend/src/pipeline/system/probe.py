"""What a file really is, as ffprobe sees it.

The builder shows it, the output follows it, the mux reads its tracks. A file
may declare no frame count, no duration or no pixel format — every such
field is null, never a guess.
"""

from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .. import runtime
from ..errors import BAD_REQUEST, UNAVAILABLE, BackendError

PROBE_TIMEOUT_SECONDS = 60

_ENTRIES = (
    "stream=index,codec_type,codec_name,width,height,r_frame_rate,nb_frames,"
    "pix_fmt,bits_per_raw_sample:format=duration,size"
)
_DEPTH_AFTER_P = re.compile(r"p(\d{2})")


@dataclass(frozen=True)
class Stream:
    index: int
    type: str  # video | audio | subtitle | attachment | data
    codec: str


def probe_video(path: str) -> dict[str, Any]:
    """The source's facts for the builder."""
    source = Path(path)

    return describe(read(source), str(source.resolve()))


def read(source: Path) -> dict[str, Any]:
    """ffprobe's raw answer for a file, as JSON."""
    exe = runtime.ffprobe_path()
    if not exe.exists():
        raise BackendError(UNAVAILABLE, f"ffprobe is missing from the runtime: {exe}")

    result = subprocess.run(
        [
            str(exe),
            "-v",
            "error",
            "-show_entries",
            _ENTRIES,
            "-of",
            "json",
            str(source),
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=PROBE_TIMEOUT_SECONDS,
        check=False,
    )

    if result.returncode != 0:
        reason = (
            result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "ffprobe failed"
        )
        raise BackendError(BAD_REQUEST, f"Cannot read {source.name}: {reason}")

    return json.loads(result.stdout)


def describe(raw: dict[str, Any], path: str = "") -> dict[str, Any]:
    found = streams(raw)
    video = next((stream for stream in found if stream.type == "video"), None)

    if video is None:
        raise BackendError(BAD_REQUEST, "The file has no video track")

    first = next(item for item in raw.get("streams") or [] if item.get("codec_type") == "video")
    container = raw.get("format") or {}
    frames = first.get("nb_frames")
    size = _first_number(container.get("size"))

    return {
        "path": path,
        "width": int(first.get("width") or 0),
        "height": int(first.get("height") or 0),
        "fps": _rate(str(first.get("r_frame_rate") or "")),
        "durationSeconds": _rounded(
            _first_number(container.get("duration"), first.get("duration"))
        ),
        "frameCount": int(frames) if str(frames or "").isdigit() and int(frames) > 0 else None,
        "pixFmt": first.get("pix_fmt") or None,
        "bitDepth": _depth(first),
        "sizeBytes": int(size) if size is not None else None,
        "streams": [{"index": s.index, "type": s.type, "codec": s.codec} for s in found],
    }


def streams(raw: dict[str, Any]) -> list[Stream]:
    return [
        Stream(
            index=int(item.get("index", 0)),
            type=str(item.get("codec_type", "data")),
            codec=str(item.get("codec_name", "")),
        )
        for item in raw.get("streams") or []
    ]


def _rate(fraction: str) -> float | None:
    numerator, _, denominator = fraction.partition("/")

    try:
        top = float(numerator)
        bottom = float(denominator) if denominator else 1.0
    except ValueError:
        return None

    return round(top / bottom, 3) if top > 0 and bottom > 0 else None


def _depth(video: dict[str, Any]) -> int | None:
    declared = str(video.get("bits_per_raw_sample") or "")

    if declared.isdigit() and int(declared) > 0:
        return int(declared)

    pix_fmt = str(video.get("pix_fmt") or "")
    named = _DEPTH_AFTER_P.search(pix_fmt)

    if named:
        return int(named.group(1))

    if "16" in pix_fmt or "48" in pix_fmt or "64" in pix_fmt:
        return 16

    return 8 if pix_fmt else None


def _first_number(*values: Any) -> float | None:
    for value in values:
        try:
            number = float(value)  # type: ignore[arg-type]
        except (TypeError, ValueError):
            continue

        if number > 0:
            return number

    return None


def _rounded(value: float | None) -> float | None:
    return round(value, 3) if value is not None else None
