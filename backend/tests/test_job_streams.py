"""Jobs whose models take the streams that fit on the card — the real backend, runtime and GPU."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from pipeline.render.stream_fit import MB_PER_MEGAPIXEL, fit_streams, streams_line
from pipeline.system.info import gpu_memory_mb
from support.backend import Backend, spec
from support.clips import dimensions, frames_of, make_clip
from test_job import INTERPOLATE, run_job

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


def _said_about_streams(asked: int, shown: tuple[int, int], kind: str) -> str | None:
    """What the job log owes about its streams on this card: nothing when none would be cut."""
    memory = gpu_memory_mb()
    assert memory is not None, "this card does not say its memory, so nothing here can be checked"
    streams, each = fit_streams(asked, shown, MB_PER_MEGAPIXEL[kind], memory)

    return None if streams == asked else streams_line(streams, asked, each, memory)


def _finished(tmp_path: Path, source: Path, steps: list[dict[str, Any]]) -> str:
    """The log of a job that ran to its end; fails naming the log when it did not."""
    with Backend() as backend:
        job = run_job(backend, spec(source, tmp_path / "out", steps))
        done = job.done()

    assert done["ok"] is True, f"{done.get('error')}\n{job.log}"

    return job.log


def _assert_the_log_explains_its_streams(
    log: str, asked: int, shown: tuple[int, int], kind: str
) -> None:
    expected = _said_about_streams(asked, shown, kind)

    if expected is None:
        assert "Streams:" not in log, log
    else:
        assert expected in log, log


def test_a_denoise_that_asked_more_streams_than_the_card_holds_takes_the_ones_that_fit(
    tmp_path: Path,
) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(1920, 1080))
    asked = 16

    log = _finished(
        tmp_path, source, [{"kind": "denoise", "model": "drunet_deblocking", "numStreams": asked}]
    )

    # A 1080p frame reaches the model padded to its grid: 1920×1088.
    _assert_the_log_explains_its_streams(log, asked, (1920, 1088), "denoise")


def test_an_interpolation_of_a_4k_takes_the_streams_that_fit(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(3840, 2160), seconds=0.25)

    log = _finished(tmp_path, source, [INTERPOLATE])

    # 4K reaches the model padded to its grid — 3840×2176 — and is never tiled.
    _assert_the_log_explains_its_streams(log, 4, (3840, 2176), "interpolate")
    assert dimensions(tmp_path / "out" / "clip_enhancr.mkv") == (3840, 2160)
    assert frames_of(tmp_path / "out" / "clip_enhancr.mkv") == frames_of(source) * 2
