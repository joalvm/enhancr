"""Choosing the encoder a leg writes with: what this machine's ffmpeg can really do, asked of it."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any

import pytest

from pipeline.errors import UNAVAILABLE, BackendError
from pipeline.jobs import encoder_select
from pipeline.jobs.encoder_select import pick_encoder, write_file
from pipeline.jobs.progress import Info
from pipeline.protocol import Channel

A_JOB = ["hevc_nvenc", "libx265"]
A_COPY = ["h264_nvenc", "libx264"]


def clip(fmt: str) -> Info:
    return Info(
        frames=100,
        width=1920,
        height=1080,
        fps_num=24,
        fps_den=1,
        format=fmt,
        matrix="709",
        transfer=None,
        primaries=None,
    )


class _Ffmpeg:
    """What ffmpeg answers when asked about its encoders: nothing is started."""

    def __init__(
        self, formats: dict[str, set[str]], refuses: set[tuple[str, str]] = frozenset()
    ) -> None:
        self.formats = formats
        self.refuses = refuses
        self.asked: list[tuple[str, str]] = []

    def pixel_formats(self, _ffmpeg: Path, encoder: str) -> frozenset[str]:
        return frozenset(self.formats.get(encoder, ()))

    def works(self, _ffmpeg: Path, encoder: str, _width: int, _height: int, fmt: str) -> bool:
        self.asked.append((encoder, fmt))

        return (encoder, fmt) not in self.refuses


def _sink() -> tuple[Channel, str]:
    return Channel(io.StringIO()), "job"


def test_a_file_keeps_the_clips_own_depth_and_layout_when_its_encoder_writes_them(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        encoder_select,
        "encoders",
        _Ffmpeg({"hevc_nvenc": {"yuv420p", "yuv420p10le"}, "libx265": {"yuv420p"}}),
    )

    encoder, pixel_format = pick_encoder(Path("ffmpeg"), A_JOB, clip("YUV420P10"), _sink())

    assert (encoder, pixel_format) == ("hevc_nvenc", "yuv420p10le")


def test_the_copy_of_a_block_is_written_as_a_browser_plays_it_whatever_the_clip_is(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    asked = _Ffmpeg({"h264_nvenc": {"yuv420p", "p010le"}, "libx264": {"yuv420p"}})
    monkeypatch.setattr(encoder_select, "encoders", asked)

    encoder, pixel_format = pick_encoder(
        Path("ffmpeg"), A_COPY, clip("YUV444P16"), _sink(), pixel_format="yuv420p"
    )

    assert (encoder, pixel_format) == ("h264_nvenc", "yuv420p")
    assert asked.asked == [("h264_nvenc", "yuv420p")]


def test_an_encoder_that_refuses_the_frame_gives_way_to_the_next_that_was_named(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    asked = _Ffmpeg(
        {"h264_nvenc": {"yuv420p"}, "libx264": {"yuv420p"}}, refuses={("h264_nvenc", "yuv420p")}
    )
    monkeypatch.setattr(encoder_select, "encoders", asked)

    encoder, pixel_format = pick_encoder(
        Path("ffmpeg"), A_COPY, clip("YUV420P8"), _sink(), pixel_format="yuv420p"
    )

    assert (encoder, pixel_format) == ("libx264", "yuv420p")
    assert asked.asked == [("h264_nvenc", "yuv420p"), ("libx264", "yuv420p")]


def test_when_nothing_named_works_it_is_a_refusal_that_says_what_was_tried(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    nothing = {("h264_nvenc", "yuv420p"), ("libx264", "yuv420p")}
    monkeypatch.setattr(
        encoder_select,
        "encoders",
        _Ffmpeg({"h264_nvenc": {"yuv420p"}, "libx264": {"yuv420p"}}, refuses=nothing),
    )

    with pytest.raises(BackendError) as failure:
        pick_encoder(Path("ffmpeg"), A_COPY, clip("YUV420P8"), _sink(), pixel_format="yuv420p")

    assert failure.value.code == UNAVAILABLE
    assert "tried h264_nvenc, libx264" in failure.value.message


def test_the_file_asked_for_is_written_with_the_first_encoder_the_machine_has(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(encoder_select, "encoders", _Ffmpeg({"hevc_nvenc": {"yuv420p"}}))
    output: dict[str, Any] = {
        "container": "mkv",
        "videoCodec": "auto",
        "quality": 20,
        "hardwareEncoder": True,
    }

    args, family = write_file(Path("ffmpeg"), output, clip("YUV420P8"), _sink())

    assert args == ["-c:v", "hevc_nvenc", "-rc", "vbr", "-cq", "20", "-pix_fmt", "yuv420p"]
    assert family == "hevc"
