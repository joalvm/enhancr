"""End-to-end format and container matrix against the real runtime and GPU."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from support.backend import Backend, spec, upscale_spec
from support.clips import audio_of, dimensions, frames_of, make_clip, video_of
from test_job import UPSCALE, finishes

pytestmark = [
    pytest.mark.gpu,
    pytest.mark.skipif(
        not Path(__file__)
        .resolve()
        .parents[2]
        .joinpath("runtime", "vs-portable", "VSPipe.exe")
        .exists(),
        reason="runtime/ is not installed",
    ),
]

SOURCES: dict[str, dict[str, Any]] = {
    "odd-dimensions": {"size": (161, 91)},
    "portrait": {"size": (96, 160)},
    "tiny": {"size": (36, 20)},
    "square": {"size": (64, 64)},
    "23.976-fps": {"rate": "24000/1001"},
    "59.94-fps": {"rate": "60000/1001", "seconds": 0.5},
    "10-bit": {"video": "hevc-10bit"},
    "4:2:2": {"video": "h264-422"},
    "4:4:4": {"video": "h264-444"},
    "grayscale": {"video": "gray"},
    "rgb": {"video": "rgb"},
    "matroska": {"suffix": ".mkv"},
    "webm-vp9": {"video": "vp9", "suffix": ".webm", "audio": "libopus"},
    "quicktime": {"suffix": ".mov"},
    "avi": {"video": "mpeg4", "suffix": ".avi", "audio": None},
    "no-audio": {"audio": None},
    "folder-with-spaces": {"folder": "mis vídeos/clip uno"},
    "unicode-path": {"folder": "vídeo ñ 测试 (1)"},
}


@pytest.mark.parametrize("name", list(SOURCES))
def test_any_video_comes_out_whole(tmp_path: Path, name: str) -> None:
    asked: dict[str, Any] = {"audio": "aac", **SOURCES[name]}
    folder = str(asked.pop("folder", ""))
    suffix = str(asked.pop("suffix", ".mp4"))
    source = make_clip(tmp_path / folder / f"clip{suffix}", **asked)
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, upscale_spec(source, out), out, f"{source.stem}_enhancr.mkv")

    src_w, src_h = dimensions(source)
    assert dimensions(output) == (src_w * 2, src_h * 2)
    assert frames_of(output) == frames_of(source)
    assert len(audio_of(output)) == (1 if asked.get("audio") else 0)


@pytest.mark.parametrize(
    ("container", "video_codec", "audio_codec"),
    [("mp4", "hevc", "aac"), ("webm", "av1", "opus"), ("mkv", "hevc", "aac")],
)
def test_the_output_container_gets_codecs_it_can_hold(
    tmp_path: Path, container: str, video_codec: str, audio_codec: str
) -> None:
    source = make_clip(tmp_path / "clip.mp4", audio="aac")
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(
            backend,
            spec(source, out, [UPSCALE], container=container),
            out,
            f"clip_enhancr.{container}",
        )

    assert video_of(output)["codec_name"] == video_codec
    assert [stream["codec_name"] for stream in audio_of(output)] == [audio_codec]
