"""Whatever range a source is tagged with, its file comes out limited-range and shows the picture.

The chain works in RGB: VapourSynth reads each source in its own range, and writes limited-range
YUV on the way back, whatever the source was tagged with. A file tagged otherwise makes ffmpeg
convert the samples against the tag; and a saved pass read back as full range hands the model
after it another picture.

The real backend, real clips, the real runtime, the real GPU."""

from __future__ import annotations

from pathlib import Path

import pytest

from support.backend import Backend, spec, upscale_spec
from support.clips import frame_luma, make_clip, range_tag
from test_job import UPSCALE, finishes, run_job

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

# How each clip is written: `tv` and `pc` show the same picture, each in its own range, and
# `none` holds the very samples of `tv` and says nothing about them. All three keep every sample.
CLIPS = {
    "tv": ("ffv1", ()),
    "none": ("lossless", ()),
    "pc": ("h264", ("-color_range", "pc", "-qp", "0")),
}


def tagged(folder: Path, tag: str, name: str = "clip") -> Path:
    """Twelve frames of the same flat greys, in mid tones where a change of range moves them."""
    video, options = CLIPS[tag]
    path = folder / f"{name}{'.avi' if tag == 'none' else '.mkv'}"

    return make_clip(path, pattern="mid", seconds=0.5, video=video, options=options)


def moved(a: Path, b: Path) -> float:
    """How far the luma of a frame of `a` lies from the same frame of `b`, at the most."""
    return float(abs(frame_luma(a) - frame_luma(b)).max())


def test_whatever_range_a_source_is_tagged_with_its_file_is_limited_and_shows_its_picture(
    tmp_path: Path,
) -> None:
    made = {}

    with Backend() as backend:
        for tag in CLIPS:
            out = tmp_path / tag
            source = tagged(tmp_path, tag)
            made[tag] = finishes(backend, spec(source, out, [UPSCALE]), out, "clip_enhancr.mkv")

    assert {range_tag(made[tag]) for tag in made} == {"tv"}
    for tag in ("none", "pc"):
        told = f"{tag}: {frame_luma(made[tag])} against {frame_luma(made['tv'])}"

        assert moved(made[tag], made["tv"]) <= 1, told


def test_a_pass_saved_for_the_next_model_is_read_back_in_the_range_it_was_written(
    tmp_path: Path,
) -> None:
    made = {}

    with Backend() as backend:
        for tag in ("tv", "pc"):
            out = tmp_path / tag
            job = run_job(
                backend, upscale_spec(tagged(tmp_path, tag, f"twice-{tag}"), out, size=720)
            )
            done = job.done()

            assert done["ok"] is True, f"{done.get('error')}\n{job.log}"
            assert "Pass 1 of 2 saved" in job.log, job.log  # the second leg read a pass
            made[tag] = out / f"twice-{tag}_enhancr.mkv"

    assert {range_tag(made[tag]) for tag in made} == {"tv"}
    assert moved(made["pc"], made["tv"]) <= 1, (
        f"{frame_luma(made['pc'])} against {frame_luma(made['tv'])}"
    )
