"""How the last leg of a block writes: master and copy from the one pipe, the context cut off."""

from __future__ import annotations

import io
import shutil
import threading
from dataclasses import replace
from typing import TYPE_CHECKING, Any

import pytest

from pipeline import runtime
from pipeline.errors import BAD_REQUEST, BackendError
from pipeline.jobs import encoder_select, stream
from pipeline.jobs.legs import Leg
from pipeline.jobs.progress import Info
from pipeline.jobs.stream import SAVED_PASS, RenderContext
from pipeline.protocol import Channel

if TYPE_CHECKING:
    from pathlib import Path

INFO = Info(
    frames=200,
    width=1920,
    height=1080,
    fps_num=24,
    fps_den=1,
    format="YUV420P8",
    matrix="709",
    transfer=1,
    primaries=1,
)
COLOR = [
    "-colorspace",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_range",
    "tv",
]


def context(tmp_path: Path, **extra: Any) -> RenderContext:
    return RenderContext(
        plan={
            "jobId": "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
            "output": {
                "container": "mkv",
                "videoCodec": "h264",
                "quality": 20,
                "hardwareEncoder": True,
            },
        },
        legs=[Leg([], saved=False)],
        workspace=tmp_path,
        part=tmp_path / "block-1.mkv",
        channel=Channel(io.StringIO()),
        cancel=threading.Event(),
        disk_free=shutil.disk_usage,
        **extra,
    )


def no_probe(monkeypatch: pytest.MonkeyPatch, encoder: str, pixel_format: str) -> None:
    """ffmpeg is not asked what it can do: this machine is said to write exactly this."""
    for module in (encoder_select, stream):
        monkeypatch.setattr(
            module, "pick_encoder", lambda *_args, **_options: (encoder, pixel_format)
        )


def test_the_last_leg_of_a_block_writes_master_and_copy_from_the_one_pipe_keeping_the_block(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    no_probe(monkeypatch, "libx264", "yuv420p")
    ctx = context(tmp_path, copy=tmp_path / "block-1.copy.mkv", trim=(4, 196))

    command = stream._encoder_command(ctx, ctx.part, None, INFO)[0]

    assert command == [
        str(runtime.ffmpeg_path()),
        "-y",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-filter_complex",
        "[0:v]setrange=tv,trim=start_frame=4:end_frame=196,setpts=PTS-STARTPTS,"
        "split=2[master][copy]",
        "-map",
        "[master]",
        *SAVED_PASS,
        *COLOR,
        "-f",
        "matroska",
        str(ctx.part),
        "-map",
        "[copy]",
        "-c:v",
        "libx264",
        "-crf",
        "20",
        "-preset",
        "fast",
        "-pix_fmt",
        "yuv420p",
        *COLOR,
        "-f",
        "matroska",
        str(ctx.copy),
    ]


def test_a_clip_shorter_than_the_frames_to_keep_is_refused_before_a_byte_is_written(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    no_probe(monkeypatch, "libx264", "yuv420p")
    ctx = context(tmp_path, copy=tmp_path / "block-1.copy.mkv", trim=(4, 196))

    with pytest.raises(BackendError) as failure:
        stream._encoder_command(ctx, ctx.part, None, replace(INFO, frames=100))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == (
        "the source has fewer frames than the block was cut for: 100 came where 196 were needed"
    )


def test_a_leg_that_writes_the_file_a_person_asked_for_keeps_every_frame(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    no_probe(monkeypatch, "hevc_nvenc", "yuv420p")
    ctx = context(tmp_path)

    command, codec = stream._encoder_command(ctx, ctx.part, None, INFO)

    assert command == [
        str(runtime.ffmpeg_path()),
        "-y",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-vf",
        "setrange=tv",
        "-c:v",
        "hevc_nvenc",
        "-rc",
        "vbr",
        "-cq",
        "20",
        "-pix_fmt",
        "yuv420p",
        *COLOR,
        "-f",
        "matroska",
        str(ctx.part),
    ]
    assert codec == "hevc"


def test_the_copy_is_chosen_from_the_codecs_a_browser_plays_even_when_asked_for_another(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The chain's own file may be anything; what the browser plays is always H.264 or nothing."""
    asked: list[tuple[str, ...]] = []

    def pick(_ffmpeg, candidates, _info, _sink, **_options):
        asked.append(tuple(candidates))

        return "h264_nvenc", "yuv420p"

    monkeypatch.setattr(stream, "pick_encoder", pick)
    ctx = context(tmp_path, copy=tmp_path / "block-1.copy.mkv", trim=None)

    stream._encoder_command(ctx, ctx.part, None, INFO)

    assert asked == [("h264_nvenc", "libx264")]
