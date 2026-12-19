"""Chains of several legs end to end: each model alone on the card, its pass saved to disk.

The real backend, real clips, the real runtime, the real GPU."""

from __future__ import annotations

import re
import tempfile
from pathlib import Path

import pytest

from support.backend import Backend, processes_left, spec, upscale_spec
from support.clips import dimensions, fps_of, frames_of, make_clip
from test_job import INTERPOLATE, SHARPEN, UPSCALE, finishes, run_job

DENOISE = {"kind": "denoise", "model": "drunet_deblocking"}

# Run inside the backend before it starts: the disk says it has no room left, and nothing else
# changes.
NO_ROOM = """\
import shutil

_asked = shutil.disk_usage
shutil.disk_usage = lambda path: _asked(path)._replace(free=0)
"""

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


def _passes_saved() -> set[Path]:
    """The job folders in the temp directory: a job that ends takes its saved passes with it."""
    return set(Path(tempfile.gettempdir()).glob("enhancr-*"))


def test_a_chain_runs_its_steps_in_order(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", seconds=1)
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(
            backend,
            spec(source, out, [SHARPEN, DENOISE, UPSCALE, INTERPOLATE]),
            out,
            "clip_enhancr.mkv",
        )

    assert dimensions(output) == (320, 192)
    assert frames_of(output) == frames_of(source) * 2
    assert fps_of(output) == 48


def test_a_chain_of_models_runs_one_at_a_time_and_saves_what_the_one_before_made(
    tmp_path: Path,
) -> None:
    source = make_clip(tmp_path / "clip.mp4", seconds=1)
    out = tmp_path / "out"
    before = _passes_saved()

    with Backend() as backend:
        job = run_job(backend, spec(source, out, [SHARPEN, UPSCALE, INTERPOLATE]))
        done = job.done()

    assert done["ok"] is True, f"{done.get('error')}\n{job.log}"
    # The upscale and what is cheap before it are one leg; the interpolation reads what it saved.
    assert re.search(r"Pass 1 of 2 saved: 320×192, 24 frames, \d+ MB", job.log), job.log
    assert [dimensions(out / "clip_enhancr.mkv"), frames_of(out / "clip_enhancr.mkv")] == [
        (320, 192),
        48,
    ]
    assert _passes_saved() == before
    # Told in frames of the file that comes out: the first leg ends at its share of the work —
    # 24 frames of upscale, then 48 of interpolation — with the rest still to come.
    progress = backend.of_job(job.id, "job.progress")
    frames = [event["frame"] for event in progress]
    told = [(event["frame"], event["totalFrames"], event["etaSeconds"]) for event in progress]
    first = job.standing_when("Pass 1 of 2 saved")

    assert (first["frame"], first["totalFrames"]) == (16, 48), f"{told}\n{job.log}"
    # Never "nothing left" at the first leg's end; with no speed measured yet, no estimate at all.
    assert first["etaSeconds"] != 0, f"{told}\n{job.log}"
    assert len(frames) > 2, job.log
    assert frames == sorted(frames), told
    assert progress[-1]["frame"] == progress[-1]["totalFrames"] == 48, told
    assert progress[-1]["etaSeconds"] == 0, told


def test_an_upscale_in_two_passes_ends_at_the_size_asked_and_takes_its_pass_with_it(
    tmp_path: Path,
) -> None:
    source = make_clip(tmp_path / "clip.mp4")
    out = tmp_path / "out"
    before = _passes_saved()

    with Backend() as backend:
        job = run_job(backend, upscale_spec(source, out, size=720))
        done = job.done()

    assert done["ok"] is True, f"{done.get('error')}\n{job.log}"
    assert "Upscale to 1200×720 · ×2 twice, via 600×360" in job.log, job.log
    assert re.search(r"Pass 1 of 2 saved: 600×360, \d+ frames, \d+ MB", job.log), job.log
    assert dimensions(out / "clip_enhancr.mkv") == (1200, 720)
    assert frames_of(out / "clip_enhancr.mkv") == frames_of(source)
    assert _passes_saved() == before


def test_a_pass_that_will_not_fit_stops_the_job_at_once_and_leaves_nothing_behind(
    tmp_path: Path,
) -> None:
    # 720p to 4K is two passes, so the first is saved to disk; tiny tiles make it slow enough to
    # be caught a dozen frames in, with the engine warm or cold.
    source = make_clip(tmp_path / "clip.mp4", size=(1280, 720), seconds=4)
    out = tmp_path / "out"
    before = _passes_saved()
    slow = upscale_spec(source, out, size=2160, tiling=True, tileSize="64x64")

    with Backend(before=NO_ROOM) as backend:
        job = run_job(backend, slow)
        done = job.done()
        told = backend.of_job(job.id, "job.progress")

    assert done["ok"] is False, job.log
    assert done["error"]["code"] == "disk-space", job.log
    assert re.search(
        r"the pass still needs about [\d,]+ MB and the disk has 0 MB", done["error"]["message"]
    )
    # Stopped a dozen frames into the first pass, not after it: nothing was ever saved.
    assert "Pass 1 of 2 saved" not in job.log, job.log
    assert told[-1]["frame"] < frames_of(source), job.log
    assert list(out.iterdir()) == [], job.log
    assert _passes_saved() == before, job.log
    assert processes_left("VSPipe.exe", "ffmpeg.exe") == []
