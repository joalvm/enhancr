"""What the app asks the backend about one block, as its contract says it."""

from __future__ import annotations

from typing import Any

BLOCK = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"
RECIPE = "9f2c41d7a8b34e6f"
FOLDER = "D:/projects/a-project/processed/clip/9f2c41d7a8b34e6f"
UPSCALE = {"kind": "upscale", "model": "2x-LiveActionV1", "tiling": False}


def a_block(**overrides: Any) -> dict[str, Any]:
    """The second block of a ten-second clip at 24 fps, asked upscaled."""
    return {
        "id": BLOCK,
        "source": "D:/videos/clip.mp4",
        "frameCount": 240,
        "fpsNum": 24,
        "fpsDen": 1,
        "index": 1,
        "steps": [UPSCALE],
        "recipe": RECIPE,
        "folder": FOLDER,
        **overrides,
    }
