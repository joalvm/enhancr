"""What this machine's ffmpeg can write — asked once per backend process."""

from __future__ import annotations

import subprocess
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable
    from pathlib import Path

_HEADER = "Supported pixel formats:"
PROBE_TIMEOUT_SECONDS = 60

_cache: dict[str, frozenset[str]] = {}
_capable: dict[tuple[str, str, int, int, str], bool] = {}


def available(ffmpeg: Path) -> frozenset[str]:
    """Names of every encoder ffmpeg here was built with (`hevc_nvenc`, `libx265`…)."""
    return _cached(f"encoders:{ffmpeg}", ffmpeg, ["-encoders"], _parse_encoders)


def pixel_formats(ffmpeg: Path, encoder: str) -> frozenset[str]:
    """The pixel formats an encoder accepts, in its own order of preference."""
    return _cached(
        f"formats:{ffmpeg}:{encoder}", ffmpeg, ["-h", f"encoder={encoder}"], _parse_formats
    )


def works(  # noqa: PLR0913, PLR0917 — stable 5-arg probe signature used by callers and tests
    ffmpeg: Path, encoder: str, width: int, height: int, pixel_format: str
) -> bool:
    """Whether this machine can really encode one such frame."""
    key = (str(ffmpeg), encoder, width, height, pixel_format)

    if key not in _capable:
        _capable[key] = _probe(ffmpeg, encoder, (width, height), pixel_format)

    return _capable[key]


def _probe(ffmpeg: Path, encoder: str, size: tuple[int, int], pixel_format: str) -> bool:
    width, height = size
    try:
        probe = subprocess.run(
            [
                str(ffmpeg),
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                f"color=black:s={width}x{height}:r=24",
                "-frames:v",
                "1",
                "-c:v",
                encoder,
                "-pix_fmt",
                pixel_format,
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            timeout=PROBE_TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return False

    return probe.returncode == 0


def _cached(
    key: str, ffmpeg: Path, arguments: list[str], parse: Callable[[str], list[str]]
) -> frozenset[str]:
    if key not in _cache:
        listing = subprocess.run(
            [str(ffmpeg), "-hide_banner", *arguments],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
            check=False,
        )
        _cache[key] = frozenset(parse(listing.stdout))

    return _cache[key]


def _parse_encoders(listing: str) -> list[str]:
    names: list[str] = []
    for line in listing.splitlines():
        columns = line.split()
        if len(columns) >= 2 and columns[0][0] in "VAS" and "." in columns[0]:
            names.append(columns[1])

    return names


def _parse_formats(listing: str) -> list[str]:
    for line in listing.splitlines():
        if line.strip().startswith(_HEADER):
            return line.split(":", 1)[1].split()

    return []
