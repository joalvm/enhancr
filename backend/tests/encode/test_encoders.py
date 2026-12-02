"""Asking ffmpeg what it can really do — with the runtime's own binaries."""

from __future__ import annotations

from pathlib import Path

import pytest

from pipeline import runtime
from pipeline.encode import encoders

pytestmark = pytest.mark.skipif(
    not Path(__file__).resolve().parents[3].joinpath("runtime", "bin", "ffmpeg.exe").exists(),
    reason="runtime/ is not installed",
)


def test_an_encoder_that_exists_encodes_a_frame_it_accepts() -> None:
    ffmpeg = runtime.ffmpeg_path()

    assert encoders.works(ffmpeg, "libx264", 72, 40, "yuv420p")
    assert encoders.available(ffmpeg) >= {"libx264", "libx265"}


def test_an_encoder_that_does_not_exist_is_not_capable() -> None:
    assert not encoders.works(runtime.ffmpeg_path(), "no_such_encoder", 72, 40, "yuv420p")


def test_a_frame_below_nvenc_minimum_is_refused_by_nvenc() -> None:
    ffmpeg = runtime.ffmpeg_path()

    if not encoders.works(ffmpeg, "hevc_nvenc", 256, 256, "yuv420p"):
        pytest.skip("no NVENC on this machine")

    # A 2× upscaled 36×20 clip: NVENC refuses it, and software must take over.
    assert not encoders.works(ffmpeg, "hevc_nvenc", 72, 40, "yuv420p")
    assert encoders.works(ffmpeg, "libx264", 72, 40, "yuv420p")


def test_pixel_formats_come_from_the_encoder_itself() -> None:
    assert "yuv420p" in encoders.pixel_formats(runtime.ffmpeg_path(), "libx264")
