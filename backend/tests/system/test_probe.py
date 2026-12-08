"""Reading what a file is from ffprobe's answer — null where the file says nothing."""

from __future__ import annotations

from pipeline.errors import BackendError
from pipeline.system.probe import Sound, describe, sound, streams


def raw(*items: dict, duration: str = "10.5", size: str = "2048") -> dict:
    return {"streams": list(items), "format": {"duration": duration, "size": size}}


def test_a_video_with_declared_facts() -> None:
    facts = describe(
        raw(
            {
                "index": 0,
                "codec_type": "video",
                "codec_name": "h264",
                "width": 854,
                "height": 480,
                "r_frame_rate": "24000/1001",
                "nb_frames": "1422",
                "pix_fmt": "yuv420p",
            },
            {"index": 1, "codec_type": "audio", "codec_name": "aac"},
        ),
        "C:/videos/clip.mp4",
    )

    assert facts == {
        "path": "C:/videos/clip.mp4",
        "width": 854,
        "height": 480,
        "fps": 23.976,
        "fpsNum": 24000,
        "fpsDen": 1001,
        "durationSeconds": 10.5,
        "frameCount": 1422,
        "pixFmt": "yuv420p",
        "bitDepth": 8,
        "sizeBytes": 2048,
        "streams": [
            {"index": 0, "type": "video", "codec": "h264"},
            {"index": 1, "type": "audio", "codec": "aac"},
        ],
    }


def test_what_the_file_does_not_declare_is_null_never_a_guess() -> None:
    facts = describe(
        raw(
            {"index": 0, "codec_type": "video", "codec_name": "vp9", "width": 64, "height": 64},
            duration="N/A",
            size="0",
        ),
        "x.webm",
    )

    assert facts["fps"] is None
    assert facts["fpsNum"] is None
    assert facts["fpsDen"] is None
    assert facts["durationSeconds"] is None
    assert facts["frameCount"] is None
    assert facts["sizeBytes"] is None


def test_the_rate_is_given_as_the_container_declares_it() -> None:
    """The editor cuts in frames, so it needs the exact fraction and not the rounded number."""
    facts = describe(
        raw({"index": 0, "codec_type": "video", "codec_name": "h264", "r_frame_rate": "24000/1001"})
    )

    assert (facts["fpsNum"], facts["fpsDen"], facts["fps"]) == (24000, 1001, 23.976)


def test_a_rate_written_without_a_denominator_is_over_one() -> None:
    facts = describe(
        raw({"index": 0, "codec_type": "video", "codec_name": "h264", "r_frame_rate": "25"})
    )

    assert (facts["fpsNum"], facts["fpsDen"], facts["fps"]) == (25, 1, 25.0)


def test_depth_comes_from_the_format_name_when_the_file_does_not_say_it() -> None:
    ten = describe(
        raw(
            {
                "index": 0,
                "codec_type": "video",
                "codec_name": "hevc",
                "width": 2,
                "height": 2,
                "pix_fmt": "yuv420p10le",
            }
        )
    )
    rgb = describe(
        raw(
            {
                "index": 0,
                "codec_type": "video",
                "codec_name": "prores",
                "width": 2,
                "height": 2,
                "pix_fmt": "rgb48le",
            }
        )
    )
    declared = describe(
        raw(
            {
                "index": 0,
                "codec_type": "video",
                "codec_name": "ffv1",
                "width": 2,
                "height": 2,
                "pix_fmt": "bgr0",
                "bits_per_raw_sample": "10",
            }
        )
    )

    assert (ten["bitDepth"], rgb["bitDepth"], declared["bitDepth"]) == (10, 16, 10)


def test_a_file_without_a_video_track_is_refused() -> None:
    try:
        describe(raw({"index": 0, "codec_type": "audio", "codec_name": "aac"}))
    except BackendError as failure:
        assert failure.code == "bad-request"
    else:
        raise AssertionError("an audio-only file was accepted as a video")


def test_the_sound_of_a_file_is_its_first_audio_track_or_nothing() -> None:
    silent = raw({"index": 0, "codec_type": "video", "codec_name": "h264"})
    spoken = raw(
        {"index": 0, "codec_type": "video", "codec_name": "h264"},
        {
            "index": 1,
            "codec_type": "audio",
            "codec_name": "aac",
            "sample_rate": "48000",
            "channels": 2,
        },
    )

    assert sound(spoken) == Sound(48000, 2)
    assert sound(silent) is None


def test_every_track_is_listed_for_the_mux() -> None:
    listed = streams(
        raw(
            {"index": 0, "codec_type": "video", "codec_name": "h264"},
            {"index": 3, "codec_type": "attachment", "codec_name": "ttf"},
        )
    )

    assert [(stream.index, stream.type, stream.codec) for stream in listed] == [
        (0, "video", "h264"),
        (3, "attachment", "ttf"),
    ]
