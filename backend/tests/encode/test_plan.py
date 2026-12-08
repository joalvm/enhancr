"""Which encoders to try, which pixel format, which color tags — decided from what the job asked."""

from __future__ import annotations

import pytest

from pipeline.encode.plan import (
    choose_pix_fmt,
    color_args,
    encode_args,
    encoder_candidates,
    pix_fmt,
)


def test_auto_tries_the_hardware_hevc_first_and_never_runs_out_of_options() -> None:
    assert encoder_candidates("mkv", "auto", True) == [
        "hevc_nvenc",
        "h264_nvenc",
        "av1_nvenc",
        "libx265",
        "libx264",
        "libsvtav1",
    ]


def test_a_named_codec_comes_first_in_hardware_and_in_software() -> None:
    assert encoder_candidates("mp4", "h264", True) == [
        "h264_nvenc",
        "hevc_nvenc",
        "av1_nvenc",
        "libx264",
        "libx265",
        "libsvtav1",
    ]


def test_without_hardware_only_software_encoders_are_tried() -> None:
    assert encoder_candidates("mkv", "auto", False) == ["libx265", "libx264", "libsvtav1"]


def test_webm_only_gets_what_it_can_hold() -> None:
    assert encoder_candidates("webm", "hevc", True) == ["av1_nvenc", "libsvtav1", "libvpx-vp9"]
    assert encoder_candidates("webm", "auto", False) == ["libsvtav1", "libvpx-vp9"]


@pytest.mark.parametrize(
    ("format_name", "expected"),
    [
        ("YUV420P8", "yuv420p"),
        ("YUV420P10", "yuv420p10le"),
        ("YUV422P10", "yuv422p10le"),
        ("YUV444P16", "yuv444p16le"),
    ],
)
def test_each_layout_keeps_its_depth(format_name: str, expected: str) -> None:
    assert pix_fmt(format_name) == expected


def test_the_source_format_is_kept_when_the_encoder_writes_it() -> None:
    nvenc = {"yuv420p", "nv12", "p010le", "yuv420p10le", "yuv444p"}

    assert choose_pix_fmt("yuv420p10le", nvenc) == "yuv420p10le"


def test_depth_survives_when_the_encoder_lacks_the_chroma_layout() -> None:
    nvenc = {"yuv420p", "nv12", "p010le", "yuv420p10le", "yuv444p"}

    assert choose_pix_fmt("yuv422p10le", nvenc) == "yuv420p10le"
    assert choose_pix_fmt("yuv422p", nvenc) == "yuv420p"


def test_the_color_tags_become_ffmpeg_options() -> None:
    assert color_args("170m", 16, 9) == [
        "-colorspace",
        "smpte170m",
        "-color_trc",
        "smpte2084",
        "-color_primaries",
        "bt2020",
        "-color_range",
        "tv",
    ]


def test_a_tag_nobody_declared_is_not_invented() -> None:
    assert color_args("709", None, None) == ["-colorspace", "bt709", "-color_range", "tv"]
    # The range is always told: the chain writes limited-range YUV whatever the source was tagged.
    assert color_args("ypaden", 2, 2) == ["-color_range", "tv"]


def test_the_encode_command_is_the_encoder_its_quality_and_the_format() -> None:
    assert encode_args("hevc_nvenc", 18, "yuv420p10le") == [
        "-c:v",
        "hevc_nvenc",
        "-rc",
        "vbr",
        "-cq",
        "18",
        "-pix_fmt",
        "yuv420p10le",
    ]
    assert encode_args("libx265", 20, "yuv420p")[:4] == ["-c:v", "libx265", "-crf", "20"]
