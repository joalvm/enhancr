"""The sound of an export: cut at the edge of every clip, joined, and encoded once."""

from __future__ import annotations

from pipeline.encode.cut import Heard, cut
from pipeline.system.probe import Sound

STEREO = "aformat=sample_rates=48000:channel_layouts=stereo"


def test_each_clip_keeps_its_own_stretch_of_sound_and_the_join_is_encoded_once() -> None:
    heard = cut([Heard(1.5, 3.0, "a.mp4"), Heard(0.0, 2.0, "b.mp4")], Sound(48000, 2), "mkv")

    assert heard.inputs == ("a.mp4", "b.mp4")
    assert heard.graph == (
        f"[1:a]atrim=start=1.5:end=3,apad=whole_dur=1.5,asetpts=PTS-STARTPTS,{STEREO}[a0];"
        f"[2:a]atrim=start=0:end=2,apad=whole_dur=2,asetpts=PTS-STARTPTS,{STEREO}[a1];"
        "[a0][a1]concat=n=2:v=0:a=1[a]"
    )
    assert heard.codec == "aac"


def test_a_clip_whose_medium_has_no_sound_is_silence_as_long_as_the_clip() -> None:
    heard = cut([Heard(1.0, 2.5, None), Heard(0, 1.0, "b.mp4")], Sound(44100, 6), "mp4")
    five_one = "aformat=sample_rates=44100:channel_layouts=5.1"

    assert heard.inputs == ("b.mp4",)  # the first input is the video: sound starts at the second
    assert heard.graph == (
        "anullsrc=channel_layout=5.1:sample_rate=44100,atrim=start=0:end=1.5,"
        f"asetpts=PTS-STARTPTS,{five_one}[a0];"
        "[1:a]atrim=start=0:end=1,apad=whole_dur=1,asetpts=PTS-STARTPTS,"
        f"{five_one}[a1];"
        "[a0][a1]concat=n=2:v=0:a=1[a]"
    )
    assert heard.codec == "aac"


def test_clips_of_the_same_medium_are_read_from_one_input() -> None:
    heard = cut(
        [Heard(0.0, 1.0, "a.mp4"), Heard(2.0, 3.0, "a.mp4"), Heard(0, 1, "b.mp4")],
        Sound(48000, 2),
        "mkv",
    )

    assert heard.inputs == ("a.mp4", "b.mp4")
    assert "[1:a]atrim=start=0:end=1,apad=whole_dur=1," in heard.graph
    assert "[1:a]atrim=start=2:end=3,apad=whole_dur=1," in heard.graph
    assert "[2:a]atrim=start=0:end=1,apad=whole_dur=1," in heard.graph


def test_a_clip_that_starts_between_two_seconds_is_cut_where_its_frame_is() -> None:
    """100 frames at 23.976 a second is 4.170833333 s: as fine as ffmpeg hears time."""
    heard = cut([Heard(100 * 1001 / 24000, 101 * 1001 / 24000, "a.mp4")], Sound(48000, 2), "mkv")

    assert heard.graph.startswith(
        "[1:a]atrim=start=4.170833333:end=4.212541667,apad=whole_dur=0.041708333,"
    )


def test_the_codec_is_the_one_every_player_of_the_container_hears() -> None:
    codecs = [
        cut([Heard(0, 1, "a.mp4")], Sound(48000, 2), container).codec
        for container in ("mkv", "mp4", "webm")
    ]

    assert codecs == ["aac", "aac", "libopus"]
