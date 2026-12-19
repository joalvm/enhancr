"""An editing project as the app sends it: its media, its canvas, its track and its output.

The medium is the one the block tests cut: ten seconds at 24 fps, 160×96 — the size the
synthetic clips come in — so its blocks are the frames 0–48, 48–144 and 144–240.
"""

from __future__ import annotations

import json
from typing import TYPE_CHECKING, Any

from support.blocks import RECIPE

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path

PROJECT = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"
EXPORT = "11111111-2222-4333-8444-555555555555"
MEDIA = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
OTHER = "01234567-89ab-4cde-8fab-0123456789ab"
CLIP = "00000000-0000-4000-8000-000000000001"
FIT = {"zoom": 1, "x": 0, "y": 0}
BOUNDS = (0, 48, 144, 240)


def a_medium(**overrides: Any) -> dict[str, Any]:
    return {
        "id": MEDIA,
        "path": "D:/videos/clip.mp4",
        "name": "clip.mp4",
        "width": 160,
        "height": 96,
        "fpsNum": 24,
        "fpsDen": 1,
        "frameCount": 240,
        **overrides,
    }


def a_clip(**overrides: Any) -> dict[str, Any]:
    """The second block of its medium — frames 48 to 143 — fitted on the canvas."""
    return {
        "id": CLIP,
        "mediaId": MEDIA,
        "sourceStart": 48,
        "sourceEnd": 144,
        "framing": dict(FIT),
        **overrides,
    }


def a_track(*clips: dict[str, Any]) -> list[dict[str, Any]]:
    """The project's one video track, holding these clips in this order."""
    return [{"kind": "video", "clips": list(clips)}]


def a_project(**overrides: Any) -> dict[str, Any]:
    return {
        "id": PROJECT,
        "media": [a_medium()],
        "canvas": {"width": 160, "height": 96, "fpsNum": 24, "fpsDen": 1},
        "tracks": a_track(a_clip()),
        "steps": [],
        "output": {
            "directory": "D:/videos/out",
            "container": "mkv",
            "videoCodec": "auto",
            "quality": 18,
            "hardwareEncoder": True,
        },
        "createdAt": 1,
        "updatedAt": 1,
        **overrides,
    }


def an_export(**overrides: Any) -> dict[str, Any]:
    """A project asked of the backend as one file. A project with improvements says where the
    blocks of each medium were processed; one that only cuts names no folder."""
    return {"id": EXPORT, "project": a_project(), "processed": {}, **overrides}


def with_blocks(folder: Path, frames: Sequence[int] = (48, 96, 96)) -> str:
    """Writes the manifest of every block of the medium: block `i` is the medium's frames
    `[BOUNDS[i], BOUNDS[i + 1])` and its master holds `frames[i]` of the chain. Says where."""
    folder.mkdir(parents=True, exist_ok=True)

    for index, count in enumerate(frames):
        (folder / f"block-{index}.json").write_text(
            json.dumps(
                {
                    "index": index,
                    "recipe": RECIPE,
                    "start": BOUNDS[index],
                    "end": BOUNDS[index + 1],
                    "frames": count,
                    "width": 160,
                    "height": 96,
                    "fpsNum": 24,
                    "fpsDen": 1,
                }
            ),
            encoding="utf-8",
        )

    return str(folder)
