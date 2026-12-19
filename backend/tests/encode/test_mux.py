"""The mux: what goes back on the video, per container — argument building over what ffprobe saw."""

from __future__ import annotations

from pipeline.encode.mux import container_args, mux_plan
from pipeline.system.probe import Stream

VIDEO = Stream(index=0, type="video", codec="h264")
AAC = Stream(index=1, type="audio", codec="aac")
FLAC = Stream(index=1, type="audio", codec="flac")
SRT = Stream(index=2, type="subtitle", codec="subrip")
PGS = Stream(index=3, type="subtitle", codec="hdmv_pgs_subtitle")
FONT = Stream(index=4, type="attachment", codec="ttf")


def test_matroska_keeps_every_track_as_it_is() -> None:
    plan = mux_plan("mkv", "hevc", [VIDEO, FLAC, SRT, PGS, FONT])

    assert plan is not None
    assert plan.args == (
        "-map",
        "0:v:0",
        "-map",
        "1:1",
        "-map",
        "1:2",
        "-map",
        "1:3",
        "-map",
        "1:t?",
        "-map_metadata",
        "1",
        "-map_chapters",
        "1",
        "-c:v",
        "copy",
        "-c:a",
        "copy",
        "-c:s",
        "copy",
    )
    assert plan.notes == ()


def test_a_matroska_render_with_nothing_to_add_is_already_the_file() -> None:
    assert mux_plan("mkv", "hevc", [VIDEO]) is None


def test_mp4_keeps_the_audio_it_can_hold() -> None:
    plan = mux_plan("mp4", "hevc", [VIDEO, AAC, SRT])

    assert plan is not None
    assert plan.args[plan.args.index("-c:a") : plan.args.index("-c:a") + 2] == ("-c:a", "copy")
    assert plan.args[plan.args.index("-c:s") : plan.args.index("-c:s") + 2] == ("-c:s", "mov_text")
    assert "-tag:v" in plan.args and "hvc1" in plan.args
    assert plan.notes == ()


def test_mp4_re_encodes_only_the_audio_it_cannot_hold_and_says_so() -> None:
    plan = mux_plan("mp4", "h264", [VIDEO, FLAC])

    assert plan is not None
    assert "-c:a" in plan.args and "aac" in plan.args
    assert plan.args[plan.args.index("-c:v") : plan.args.index("-c:v") + 2] == ("-c:v", "copy")
    assert plan.notes == ("MP4 cannot hold flac audio — the audio is re-encoded, the video is not",)


def test_mp4_drops_bitmap_subtitles_and_says_so() -> None:
    plan = mux_plan("mp4", "h264", [VIDEO, PGS])

    assert plan is not None
    assert "1:3" not in plan.args
    assert plan.notes == ("subtitle tracks dropped — mp4 cannot hold hdmv_pgs_subtitle",)


def test_webm_takes_its_own_codecs_only() -> None:
    plan = mux_plan("webm", "av1", [VIDEO, AAC, SRT])

    assert plan is not None
    assert "libopus" in plan.args
    assert "1:2" not in plan.args  # SRT is not a WebM subtitle format
    assert len(plan.notes) == 2


def test_webm_keeps_opus_as_it_is() -> None:
    plan = mux_plan("webm", "av1", [VIDEO, Stream(1, "audio", "opus")])

    assert plan is not None
    assert plan.args[plan.args.index("-c:a") : plan.args.index("-c:a") + 2] == ("-c:a", "copy")


def test_what_a_finished_file_asks_of_its_container_is_the_same_from_whichever_way_it_comes() -> (
    None
):
    assert container_args("mkv", "hevc") == []
    assert container_args("webm", "av1") == []
    assert container_args("mp4", "h264") == ["-movflags", "+faststart"]
    assert container_args("mp4", "hevc") == ["-movflags", "+faststart", "-tag:v", "hvc1"]
