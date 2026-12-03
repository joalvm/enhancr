"""Synthetic sources for the integration tests, made with the runtime's own ffmpeg.

Each one is a real file in a real container — nothing here is a mock. The
arguments cover what "any video" means: any size, rate, depth, layout, codec
and container ffmpeg can write."""

from __future__ import annotations

import json
import subprocess
from typing import TYPE_CHECKING, Any

import numpy as np

from pipeline import runtime

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path

ENCODE = {
    "h264": ("-c:v", "libx264", "-pix_fmt", "yuv420p"),
    "h264-10bit": ("-c:v", "libx264", "-pix_fmt", "yuv420p10le"),
    "h264-422": ("-c:v", "libx264", "-pix_fmt", "yuv422p"),
    "h264-444": ("-c:v", "libx264", "-pix_fmt", "yuv444p"),
    "hevc-10bit": ("-c:v", "libx265", "-x265-params", "log-level=error", "-pix_fmt", "yuv420p10le"),
    "gray": ("-c:v", "libx264", "-pix_fmt", "gray"),
    "rgb": ("-c:v", "libx264rgb", "-pix_fmt", "rgb24"),
    "vp9": ("-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-pix_fmt", "yuv420p"),
    "mpeg4": ("-c:v", "mpeg4", "-pix_fmt", "yuv420p"),
}

PATTERNS = {
    # A colourful moving test pattern, and a flat still one for measuring what a filter adds.
    "testsrc2": "testsrc2=size={size}:rate={rate}",
    "flat": "color=c=gray:s={size}:r={rate}",
}


def make_clip(
    path: Path,
    *,
    pattern: str = "testsrc2",
    size: tuple[int, int] = (160, 96),
    rate: str = "24",
    seconds: float = 1,
    video: str = "h264",
    audio: str | None = None,
    options: Sequence[str] = (),
) -> Path:
    """A clip encoded as asked. `audio` is a codec name or None."""
    path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        str(runtime.ffmpeg_path()),
        "-v",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        PATTERNS[pattern].format(size=f"{size[0]}x{size[1]}", rate=rate),
    ]

    if audio:
        command += ["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000"]

    # Output options come after every input — earlier, they would apply to the inputs too.
    command += ["-t", str(seconds), *options, *ENCODE[video]]

    if audio:
        command += ["-c:a", audio, "-shortest"]

    command.append(str(path))
    made = subprocess.run(
        command, capture_output=True, text=True, encoding="utf-8", errors="replace"
    )

    if made.returncode != 0:
        raise RuntimeError(f"could not make the test clip {path.name}: {made.stderr.strip()}")

    return path


def probe(path: Path) -> dict[str, Any]:
    """ffprobe's view of a file: its streams with what the tests assert on.

    Frames are counted by decoding: Matroska files do not declare a frame count."""
    result = subprocess.run(
        [
            str(runtime.ffprobe_path()),
            "-v",
            "error",
            "-count_frames",
            "-show_entries",
            "stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,nb_read_frames:format=duration",
            "-of",
            "json",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )

    return json.loads(result.stdout)


def video_of(path: Path) -> dict[str, Any]:
    return next(stream for stream in probe(path)["streams"] if stream["codec_type"] == "video")


def audio_of(path: Path) -> list[dict[str, Any]]:
    return [stream for stream in probe(path)["streams"] if stream["codec_type"] == "audio"]


def dimensions(path: Path) -> tuple[int, int]:
    video = video_of(path)

    return video["width"], video["height"]


def frames_of(path: Path) -> int:
    return int(video_of(path)["nb_read_frames"])


def fps_of(path: Path) -> float:
    numerator, _, denominator = video_of(path)["r_frame_rate"].partition("/")

    return round(int(numerator) / int(denominator or 1), 2)


def gray_frames(path: Path, count: int = 4) -> np.ndarray:
    """The first `count` frames' luma planes, decoded, one row per frame."""
    width, height = dimensions(path)
    raw = subprocess.run(
        [
            str(runtime.ffmpeg_path()),
            "-v",
            "error",
            "-i",
            str(path),
            "-frames:v",
            str(count),
            "-f",
            "rawvideo",
            "-pix_fmt",
            "gray",
            "-",
        ],
        check=True,
        capture_output=True,
    ).stdout

    return np.frombuffer(raw, dtype=np.uint8).reshape(count, width * height)
