"""The second pass: puts source audio, subtitles, chapters and attachments back on the render.

Nothing is re-encoded unless the container cannot hold it — then only the
audio is, and the log says so. Pure: what ffprobe saw in, ffmpeg argv out.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from .cut import AUDIO_CODECS

if TYPE_CHECKING:
    from collections.abc import Callable, Sequence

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


@dataclass(frozen=True, slots=True)
class _Classified:
    audio: tuple[Stream, ...]
    subtitles: tuple[Stream, ...]
    kept: tuple[Stream, ...]
    attachments: bool
    reencode_audio: bool


def mux_plan(container: str, video_codec: str, streams: Sequence[Stream]) -> MuxPlan | None:
    """None when there is nothing to add and the render already is the file."""
    info = _classify(container, streams)

    if not info.audio and not info.kept and not info.attachments and container == "mkv":
        return None  # the render already is the file

    notes = _mux_notes(container, info)
    args = _mux_args(container, video_codec, info)
    return MuxPlan(tuple(args), tuple(notes))


def _classify(container: str, streams: Sequence[Stream]) -> _Classified:
    audio = tuple(stream for stream in streams if stream.type == "audio")
    subtitles = tuple(stream for stream in streams if stream.type == "subtitle")
    kept = tuple(stream for stream in subtitles if _holds(container, _subtitles, stream.codec))
    attachments = container == "mkv" and any(stream.type == "attachment" for stream in streams)
    reencode = any(not _holds(container, _audio, stream.codec) for stream in audio)
    return _Classified(audio, subtitles, kept, attachments, reencode)


def _mux_notes(container: str, info: _Classified) -> list[str]:
    notes: list[str] = []

    if info.reencode_audio:
        codecs = ", ".join(sorted({stream.codec for stream in info.audio}))
        notes.append(
            f"{container.upper()} cannot hold {codecs} audio — "
            "the audio is re-encoded, the video is not"
        )

    if len(info.kept) != len(info.subtitles):
        codecs = ", ".join(
            sorted({stream.codec for stream in info.subtitles if stream not in info.kept})
        )
        notes.append(f"subtitle tracks dropped — {container} cannot hold {codecs}")

    return notes


def _mux_args(container: str, video_codec: str, info: _Classified) -> list[str]:
    args: list[str] = ["-map", "0:v:0"]
    args += [flag for stream in [*info.audio, *info.kept] for flag in ("-map", f"1:{stream.index}")]
    if info.attachments:
        args += ["-map", "1:t?"]

    args += ["-map_metadata", "1", "-map_chapters", "1", "-c:v", "copy"]

    if info.audio:
        codec = "copy" if not info.reencode_audio else AUDIO_CODECS[container]
        args += ["-c:a", codec]

    if info.kept:
        args += ["-c:s", "mov_text" if container == "mp4" else "copy"]

    return [*args, *container_args(container, video_codec)]


def container_args(container: str, video_codec: str) -> list[str]:
    """What a finished file asks of its container: MP4 is written to start playing at once and,
    in HEVC, under the tag every player knows."""
    if container != "mp4":
        return []

    return ["-movflags", "+faststart", *(["-tag:v", "hvc1"] if video_codec == "hevc" else [])]


def _audio(container: str) -> set[str] | None:
    return MP4_AUDIO if container == "mp4" else WEBM_AUDIO if container == "webm" else None


def _subtitles(container: str) -> set[str] | None:
    return MP4_SUBTITLES if container == "mp4" else WEBM_SUBTITLES if container == "webm" else None


def _holds(container: str, allows: Callable[[str], set[str] | None], codec: str) -> bool:
    allowed = allows(container)
    return allowed is None or codec in allowed
