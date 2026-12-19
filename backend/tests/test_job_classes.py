"""The six standalone enhancement classes end to end: real backend, real clips, real GPU.

One job per class, beside the per-mode cases the legacy restore step keeps in test_job."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from support.backend import Backend, spec
from support.clips import audio_of, dimensions, frames_of, gray_frames, make_clip
from test_job import finishes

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

# The same numbers their restore modes carried.
CLASS_SETTINGS = {
    "deband": {"range": 15, "y": 64, "cb": 64, "cr": 64},
    "temporal": {"thsad": 400, "blockSize": 16},
    "denoise": {"model": "drunet_deblocking", "sigma": 15, "numStreams": 4},
    "spatial": {"sigma": 2, "blockSize": 16},
    "sharpen": {"strength": 0.4},
    "grain": {"strength": 20, "seed": 1},
}


def class_step(kind: str) -> dict[str, Any]:
    return {"kind": kind, **CLASS_SETTINGS[kind]}


@pytest.mark.parametrize("kind", list(CLASS_SETTINGS))
def test_each_standalone_class_works_on_its_own(tmp_path: Path, kind: str) -> None:
    source = make_clip(tmp_path / "clip.mp4", audio="aac")
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, spec(source, out, [class_step(kind)]), out, "clip_enhancr.mkv")

    assert frames_of(output) == frames_of(source)
    assert dimensions(output) == dimensions(source)
    assert len(audio_of(output)) == 1
    # The picture is still a picture: no pass flattens it.
    assert float(gray_frames(output, 2)[0].std()) > 20
