"""The second pass: puts the source's audio, subtitles, chapters and attachments back on the rendered video.

Nothing is re-encoded unless the container cannot hold it — then only the
audio is, and the log says so. Pure: what ffprobe saw in, ffmpeg argv out.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass

from ..system.probe import Stream

# What each container holds by stream copy; Matroska holds everything, so it has no list.
MP4_AUDIO = {"aac", "mp3", "ac3", "eac3", "alac"}
WEBM_AUDIO = {"opus", "vorbis"}
MP4_SUBTITLES = {"subrip", "ass", "ssa", "webvtt", "mov_text"}
WEBM_SUBTITLES = {"webvtt"}
MUXER = {"mkv": "matroska", "mp4": "mp4", "webm": "webm"}


@dataclass(frozen=True)
class MuxPlan:
    """ffmpeg arguments after the two inputs (0 = render, 1 = source), and what had to give."""

    args: tuple[str, ...]
    notes: tuple[str, ...]


def mux_plan(container: str, video_codec: str, streams: Sequence[Stream]) -> MuxPlan | None:
    """None when there is nothing to add and the render already is the file."""
    audio = [stream for stream in streams if stream.type == "audio"]
    subtitles = [stream for stream in streams if stream.type == "subtitle"]
    kept = [stream for stream in subtitles if _holds(container, _subtitles, stream.codec)]
    attachments = container == "mkv" and any(stream.type == "attachment" for stream in streams)
    reencode_audio = any(not _holds(container, _audio, stream.codec) for stream in audio)
    notes: list[str] = []

    if reencode_audio:
        codecs = ", ".join(sorted({stream.codec for stream in audio}))
        notes.append(
            f"{container.upper()} cannot hold {codecs} audio — the audio is re-encoded, the video is not"
        )

    if len(kept) != len(subtitles):
        codecs = ", ".join(sorted({stream.codec for stream in subtitles if stream not in kept}))
        notes.append(f"subtitle tracks dropped — {container} cannot hold {codecs}")

    if not audio and not kept and not attachments and container == "mkv":
        return None  # the render already is the file

    args: list[str] = ["-map", "0:v:0"]
    args += [flag for stream in audio + kept for flag in ("-map", f"1:{stream.index}")]
    if attachments:
        args += ["-map", "1:t?"]

    args += ["-map_metadata", "1", "-map_chapters", "1", "-c:v", "copy"]

    if audio:
        args += ["-c:a", "copy" if not reencode_audio else ("aac" if container == "mp4" else "libopus")]

    if kept:
        # MP4 keeps text subtitles as its own text track; the others copy as they are.
        args += ["-c:s", "mov_text" if container == "mp4" else "copy"]

    if container == "mp4":
        args += ["-movflags", "+faststart"]
        if video_codec == "hevc":
            args += ["-tag:v", "hvc1"]

    return MuxPlan(tuple(args), tuple(notes))


def _audio(container: str) -> set[str] | None:
    return MP4_AUDIO if container == "mp4" else WEBM_AUDIO if container == "webm" else None


def _subtitles(container: str) -> set[str] | None:
    return MP4_SUBTITLES if container == "mp4" else WEBM_SUBTITLES if container == "webm" else None


def _holds(container: str, allows: Callable[[str], set[str] | None], codec: str) -> bool:
    # None means the container takes anything ffmpeg can copy.
    allowed = allows(container)

    return allowed is None or codec in allowed
