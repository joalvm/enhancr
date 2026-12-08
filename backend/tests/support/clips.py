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
    # Lossless like the one below, and carrying the flag every compressed file gets: limited.
    "ffv1": ("-c:v", "ffv1", "-pix_fmt", "yuv420p"),
    # Every sample kept, and no range flag: a compressed file carries one even when nobody chose it.
    "lossless": ("-c:v", "rawvideo", "-pix_fmt", "yuv420p"),
}

PATTERNS = {
    # A colourful moving test pattern, and a flat still one for measuring what a filter adds.
    "testsrc2": "testsrc2=size={size}:rate={rate}",
    "flat": "color=c=gray:s={size}:r={rate}",
    # Each frame a flat grey as bright as its number: where a stretch of frames really begins.
    "counter": "nullsrc=s={size}:r={rate},geq=lum=N:cb=128:cr=128",
    # The same, ten levels apart and away from black: what a change of range moves.
    "mid": "nullsrc=s={size}:r={rate},geq=lum=48+10*N:cb=128:cr=128",
}
# What a clip with sound carries: a tone that never stops, and a beep from its first second to
# its second half — where a stretch of sound really is once its clip is cut.
SOUNDS = {
    "sine": "sine=frequency=440:sample_rate=48000",
    "beep": "aevalsrc=0.5*sin(2*PI*1000*t)*between(t\\,1\\,1.5):s=48000",
}
SAMPLE_RATE = 48000


def make_clip(
    path: Path,
    *,
    pattern: str = "testsrc2",
    size: tuple[int, int] = (160, 96),
    rate: str = "24",
    seconds: float = 1,
    video: str = "h264",
    audio: str | None = None,
    sound: str = "sine",
    options: Sequence[str] = (),
) -> Path:
    """A clip encoded as asked. `audio` is a codec name or None; `sound`, what it carries."""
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
        command += ["-f", "lavfi", "-i", SOUNDS[sound]]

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
            "stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,color_range,nb_read_frames:format=duration",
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


def range_tag(path: Path) -> str:
    """The range a file says its samples are in: `tv`, `pc` or `unknown`."""
    return str(video_of(path)["color_range"])


def fps_of(path: Path) -> float:
    numerator, _, denominator = video_of(path)["r_frame_rate"].partition("/")

    return round(int(numerator) / int(denominator or 1), 2)


def gray_frames(path: Path, count: int | None = None, *, as_stored: bool = False) -> np.ndarray:
    """The frames' luma planes, decoded, one row per frame: the first `count`, or all of them.

    Left alone, decoding to grey lets ffmpeg stretch the luma to the range the file declares.
    `as_stored` says both ends of the conversion are full, so every sample comes out as it was
    written — as `frame_luma` reads it."""
    width, height = dimensions(path)
    command = [str(runtime.ffmpeg_path()), "-v", "error", "-i", str(path)]

    if as_stored:
        command += ["-vf", "scale=in_range=full:out_range=full"]

    if count is not None:
        command += ["-frames:v", str(count)]

    raw = subprocess.run(
        [*command, "-f", "rawvideo", "-pix_fmt", "gray", "-"], check=True, capture_output=True
    ).stdout

    return np.frombuffer(raw, dtype=np.uint8).reshape(-1, width * height)


def frame_luma(path: Path) -> np.ndarray:
    """Each frame's mean luma as the file stores it: on a counter clip, where a stretch really
    begins and ends.

    Decoding to grey alone lets ffmpeg stretch the luma to the range the file declares, so both
    ends of the conversion are said to be full: every sample comes out as it was written."""
    width, height = dimensions(path)
    raw = subprocess.run(
        [
            str(runtime.ffmpeg_path()),
            "-v",
            "error",
            "-i",
            str(path),
            "-vf",
            "scale=in_range=full:out_range=full",
            "-pix_fmt",
            "gray",
            "-f",
            "rawvideo",
            "-",
        ],
        check=True,
        capture_output=True,
    ).stdout

    return np.frombuffer(raw, dtype=np.uint8).reshape(-1, width * height).mean(axis=1).round(1)


def loudness(path: Path) -> list[float]:
    """Each video frame's share of the sound: the root mean square of what is heard while the frame
    shows — about 0.35 on the beep, about 0 elsewhere. On a file with no sound, nothing."""
    video = video_of(path)
    numerator, _, denominator = video["r_frame_rate"].partition("/")
    per_frame = SAMPLE_RATE * int(denominator or 1) / int(numerator)
    raw = subprocess.run(
        [
            str(runtime.ffmpeg_path()),
            "-v",
            "error",
            "-i",
            str(path),
            "-vn",
            "-f",
            "f32le",
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-",
        ],
        check=True,
        capture_output=True,
    ).stdout
    heard = np.frombuffer(raw, dtype="<f4")
    frames = int(video["nb_read_frames"])

    return [
        float(np.sqrt(np.mean(heard[round(at * per_frame) : round((at + 1) * per_frame)] ** 2)))
        for at in range(frames)
    ]
