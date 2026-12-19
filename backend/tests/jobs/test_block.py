"""One block end to end: the real backend, a real clip, the real runtime, the real GPU.

What a block leaves is what an export and a browser read: a master without loss holding only the
block's frames, its copy, and the manifest written last."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import pytest

from support.backend import Backend, running_processes
from support.blocks import BLOCK, RECIPE, a_block
from support.clips import dimensions, fps_of, frame_luma, frames_of, make_clip, video_of
from test_job import INTERPOLATE, UPSCALE, restore_step

pytestmark = [
    pytest.mark.gpu,
    pytest.mark.skipif(
        not Path(__file__)
        .resolve()
        .parents[3]
        .joinpath("runtime", "vs-portable", "VSPipe.exe")
        .exists(),
        reason="runtime/ is not installed",
    ),
]


def counter(path: Path) -> Path:
    """A clip where each frame is a grey as bright as its number, kept exactly and tagged with
    no range: the first and the last frame of a file say which frames of the medium it holds."""
    return make_clip(path, pattern="counter", video="lossless", seconds=10)


def run_block(backend: Backend, asked: dict[str, Any]) -> dict[str, Any]:
    """Asks for the block and waits for how it ended."""
    request_id = backend.request("blocks.process", block=asked)

    assert backend.reply_to(request_id, timeout=15)["ok"] is True

    return backend.wait_for(lambda message: message.get("type") == "block.done", timeout=240)


def test_a_block_leaves_a_master_with_its_own_frames_its_copy_and_the_manifest_written_last(
    tmp_path: Path,
) -> None:
    folder = tmp_path / "processed"
    asked = a_block(
        source=str(counter(tmp_path / "counter.avi")),
        folder=str(folder),
        steps=[restore_step("sharpen")],
    )

    with Backend() as backend:
        done = run_block(backend, asked)
        told = backend.messages

    assert done == {"type": "block.done", "blockId": BLOCK, "ok": True}, "".join(backend.stderr)
    # A block is told about the block: nothing of it is a job's event, and its running account
    # stays in the backend's own log.
    assert [message for message in told if message.get("jobId") == BLOCK] == []
    assert f"Block {BLOCK}: Rendering" in "".join(backend.stderr)

    master, copy, manifest = (
        folder / "block-1.mkv",
        folder / "block-1.copy.mkv",
        folder / "block-1.json",
    )
    assert sorted(path.name for path in folder.iterdir()) == [copy.name, manifest.name, master.name]
    assert [video_of(path)["codec_name"] for path in (master, copy)] == ["ffv1", "h264"]
    assert [video_of(path)["pix_fmt"] for path in (master, copy)] == ["yuv420p", "yuv420p"]
    assert [frames_of(path) for path in (master, copy)] == [96, 96]
    assert dimensions(copy) == (160, 96)
    # The second block of the medium: frames 48 to 143, and neither of the two around them.
    assert frame_luma(master)[[0, -1]] == pytest.approx([48, 143], abs=1), frame_luma(master)
    assert frame_luma(copy)[[0, -1]] == pytest.approx([48, 143], abs=2)
    assert json.loads(manifest.read_text(encoding="utf-8")) == {
        "index": 1,
        "recipe": RECIPE,
        "start": 48,
        "end": 144,
        "frames": 96,
        "width": 160,
        "height": 96,
        "fpsNum": 24,
        "fpsDen": 1,
    }
    assert manifest.stat().st_mtime >= max(master.stat().st_mtime, copy.stat().st_mtime)


def test_a_block_of_a_chain_keeps_its_frames_as_the_chain_makes_them(tmp_path: Path) -> None:
    folder = tmp_path / "processed"
    # Two legs — an upscale, then an interpolation that doubles what it reads — so the block's
    # frames are counted in the chain's, not in the medium's.
    asked = a_block(
        source=str(counter(tmp_path / "counter.avi")),
        folder=str(folder),
        steps=[UPSCALE, INTERPOLATE],
    )

    with Backend() as backend:
        done = run_block(backend, asked)

    assert done["ok"] is True, f"{done.get('error')}\n{''.join(backend.stderr)}"
    master, copy = folder / "block-1.mkv", folder / "block-1.copy.mkv"
    assert dimensions(master) == (320, 192)
    assert [frames_of(path) for path in (master, copy)] == [192, 192]
    assert fps_of(copy) == 48
    luma = frame_luma(master)
    assert luma[[0, -1]] == pytest.approx([48, 143.5], abs=3), luma
    assert json.loads((folder / "block-1.json").read_text(encoding="utf-8")) == {
        "index": 1,
        "recipe": RECIPE,
        "start": 48,
        "end": 144,
        "frames": 192,
        "width": 320,
        "height": 192,
        "fpsNum": 48,
        "fpsDen": 1,
    }


def test_a_block_stopped_while_it_renders_leaves_no_file_and_no_manifest(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(1280, 720), seconds=4)
    folder = tmp_path / "processed"
    # Tiles of 64 make the render slow enough to be caught in the act.
    slow = a_block(
        source=str(source),
        folder=str(folder),
        frameCount=96,
        index=0,
        steps=[{**UPSCALE, "tiling": True, "tileSize": "64x64"}],
    )

    with Backend() as backend:
        request_id = backend.request("blocks.process", block=slow)

        assert backend.reply_to(request_id, timeout=15)["ok"] is True
        backend.wait_for(lambda message: message.get("type") == "block.progress")

        half = folder / "block-0.mkv"
        deadline = time.monotonic() + 60
        while not half.exists() and time.monotonic() < deadline:
            # timing-policy: ffmpeg makes its file outside any stream the test can wait on
            time.sleep(0.05)

        assert half.exists(), "".join(backend.stderr)

        backend.close()  # the app quitting while the block renders

    assert list(folder.iterdir()) == []
    assert running_processes("VSPipe.exe", "ffmpeg.exe") == []
