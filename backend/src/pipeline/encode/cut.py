"""The sound of an export: cut at the edge of every clip, joined, and encoded once.

Pure — what the media were probed to be in, ffmpeg's graph and codec out. Every stretch is
brought to the format of the first medium that has sound, and a clip whose medium has none is
silence in it: the join never finds two formats to agree on.

Runs in no process: `jobs/compose.py` puts it between the video and the file.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Sequence

    from ..system.probe import Sound

# The codec every player of the container hears: the sound is encoded, not copied, since it is cut.
AUDIO_CODECS = {"mkv": "aac", "mp4": "aac", "webm": "libopus"}
LAYOUTS = {1: "mono", 2: "stereo", 3: "2.1", 4: "quad", 5: "5.0", 6: "5.1", 7: "6.1", 8: "7.1"}


@dataclass(frozen=True, slots=True)
class Heard:
    """What one clip adds to the sound: a stretch of its medium, `[start, end)` in seconds — or
    silence as long as the clip when the medium has none (`source` is None)."""

    start: float
    end: float
    source: str | None


@dataclass(frozen=True, slots=True)
class Cut:
    """The sound of an export as ffmpeg takes it: the files it reads after the video, the graph
    that cuts and joins them, and the codec they are encoded with, once."""

    inputs: tuple[str, ...]
    graph: str
    codec: str


def cut(clips: Sequence[Heard], sound: Sound, container: str, first_input: int = 1) -> Cut:
    """How the sound of `clips` is made. `sound` is the format every stretch is brought to: the
    first medium's that has any — a project in which none has no track to make."""
    # Each medium is read once, however many clips are cut from it.
    sources = list(dict.fromkeys(clip.source for clip in clips if clip.source is not None))
    at = {source: first_input + index for index, source in enumerate(sources)}
    labels: list[str] = []
    chains: list[str] = []

    for clip in clips:
        label = f"a{len(labels)}"
        chains.append(f"{_stretch(clip, at, sound)},asetpts=PTS-STARTPTS,{_format(sound)}[{label}]")
        labels.append(f"[{label}]")

    return Cut(
        tuple(sources),
        ";".join(chains) + f";{''.join(labels)}concat=n={len(labels)}:v=0:a=1[a]",
        AUDIO_CODECS[container],
    )


def _stretch(clip: Heard, at: dict[str, int], sound: Sound) -> str:
    """One clip's sound: a stretch of its medium, padded to the clip's length — sound that stops
    before its video does would pull everything after it earlier — or, for a medium without
    any, silence as long as the clip."""
    length = _at(clip.end - clip.start)

    if clip.source is None:
        return f"anullsrc={_silence(sound)},atrim=start=0:end={length}"

    return (
        f"[{at[clip.source]}:a]atrim=start={_at(clip.start)}:end={_at(clip.end)},"
        f"apad=whole_dur={length}"
    )


def _at(seconds: float) -> str:
    """A moment as ffmpeg reads it: no wider than a nanosecond, no zeros behind the last digit."""
    return f"{seconds:.9f}".rstrip("0").rstrip(".")


def _format(sound: Sound) -> str:
    return f"aformat=sample_rates={sound.sample_rate}:channel_layouts={_layout(sound)}"


def _silence(sound: Sound) -> str:
    return f"channel_layout={_layout(sound)}:sample_rate={sound.sample_rate}"


def _layout(sound: Sound) -> str:
    return LAYOUTS[sound.channels]
