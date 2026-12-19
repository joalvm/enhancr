"""The legs a plan's chain runs as: cut where its models are, at the size its video really has."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from pipeline.jobs.legs import legs_of
from pipeline.system import probe

A_VIDEO_720P = {
    "streams": [
        {"codec_type": "video", "index": 0, "codec_name": "h264", "width": 1280, "height": 720}
    ]
}


@pytest.fixture
def asked(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """ffprobe is not run: every video is said to be 720p, and kept by the path it was asked for."""
    seen: list[str] = []

    def read(source: Path) -> dict[str, Any]:
        seen.append(str(source))

        return A_VIDEO_720P

    monkeypatch.setattr(probe, "read", read)

    return seen


def upscale_to(target: int) -> dict[str, Any]:
    return {"kind": "upscale", "inference": {"scale": 2}, "target": target}


def test_a_plan_is_cut_where_its_models_are_at_the_size_its_video_has(asked: list[str]) -> None:
    plan = {"source": "clip.mp4", "steps": [upscale_to(2160)]}

    assert [leg.saved for leg in legs_of(plan)] == [True, False]


def test_the_video_is_asked_for_by_the_plans_own_path(asked: list[str]) -> None:
    legs_of({"source": "D:/videos/clip.mp4", "steps": [upscale_to(2160)]})

    assert asked == [str(Path("D:/videos/clip.mp4"))]
