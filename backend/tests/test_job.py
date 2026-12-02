"""Jobs end to end: the real backend, real clips, the real runtime, the real GPU."""

from __future__ import annotations

import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import pytest

from support.backend import Backend, running_processes, spec, upscale_spec
from support.clips import (
    audio_of,
    dimensions,
    fps_of,
    frames_of,
    gray_frames,
    make_clip,
    video_of,
)

pytestmark = pytest.mark.skipif(
    not Path(__file__).resolve().parents[2].joinpath("runtime", "vs-portable", "VSPipe.exe").exists(),
    reason="runtime/ is not installed",
)

UPSCALE = {"kind": "upscale", "model": "2x-LiveActionV1", "tiling": False}
INTERPOLATE = {"kind": "interpolate", "model": "rife-4.26", "multiplier": 2, "sceneDetection": True}
RESTORE_SETTINGS = {
    "deband": {"range": 15, "y": 64, "cb": 64, "cr": 64},
    "temporal": {"thsad": 400, "blockSize": 16},
    "denoiseML": {"sigma": 15},
    "spatial": {"sigma": 2, "blockSize": 16},
    "sharpen": {"strength": 0.4},
    "grain": {"strength": 20, "seed": 1},
    "faces": {"fidelity": 0.5, "maxFaces": 4},
}


def restore_step(*modes: str) -> dict[str, Any]:
    return {
        "kind": "restore",
        "model": "dpir",
        **{mode: {"enabled": mode in modes, **settings} for mode, settings in RESTORE_SETTINGS.items()},
    }


class Job:
    """One job driven through a live backend; collects everything said about it."""

    def __init__(self, backend: Backend, job_id: str) -> None:
        self.backend = backend
        self.id = job_id

    def until(self, matches: Callable[[dict[str, Any]], bool], timeout: float = 240) -> dict[str, Any]:
        return self.backend.wait_for(
            lambda message: message.get("jobId") == self.id and matches(message), timeout
        )

    def done(self, timeout: float = 240) -> dict[str, Any]:
        return self.until(lambda message: message.get("type") == "job.done", timeout)

    @property
    def log(self) -> str:
        return "\n".join(line["line"] for line in self.backend.of_job(self.id, "job.log"))


def run_job(backend: Backend, job_spec: dict[str, Any]) -> Job:
    request_id = backend.request("job.run", spec=job_spec)
    ack = backend.reply_to(request_id, timeout=15)
    assert ack["ok"] is True, ack

    return Job(backend, job_spec["id"])


def finishes(backend: Backend, job_spec: dict[str, Any], out: Path, name: str) -> Path:
    job = run_job(backend, job_spec)
    done = job.done()

    assert done["ok"] is True, f"{done.get('error')}\n{job.log}\n{''.join(backend.stderr)}"

    output = out / name
    assert output.exists(), job.log
    assert not list(out.glob("*.part.mkv")), job.log

    return output


def test_an_upscale_job_is_accepted_at_once_and_reports_its_progress(tmp_path: Path) -> None:
    # Big enough that the render takes a few seconds: speed and ETA need frames to measure.
    source = make_clip(tmp_path / "clip.mp4", size=(1280, 720), seconds=2, audio="aac")
    out = tmp_path / "out"

    with Backend() as backend:
        started = time.monotonic()
        job = run_job(backend, upscale_spec(source, out))
        assert time.monotonic() - started < 15  # accepted before the render, not after it

        done = job.done()

    assert done["ok"] is True, f"{done.get('error')}\n{job.log}"
    progress = backend.of_job(job.id, "job.progress")
    frames = [event["frame"] for event in progress]

    assert len(progress) > 1, job.log
    assert frames == sorted(frames), job.log
    assert progress[-1]["frame"] == progress[-1]["totalFrames"] == frames_of(source), job.log
    assert any(event["fps"] for event in progress), job.log
    assert any(event["etaSeconds"] for event in progress), job.log

    output = out / "clip_enhancr.mkv"
    assert dimensions(output) == (2560, 1440)
    assert frames_of(output) == frames_of(source)
    assert [stream["codec_name"] for stream in audio_of(output)] == ["aac"]


@pytest.mark.parametrize("mode", list(RESTORE_SETTINGS))
def test_each_restore_mode_works_on_its_own(tmp_path: Path, mode: str) -> None:
    source = make_clip(tmp_path / "clip.mp4", audio="aac")
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, spec(source, out, [restore_step(mode)]), out, "clip_enhancr.mkv")

    assert frames_of(output) == frames_of(source)
    assert dimensions(output) == dimensions(source)
    assert len(audio_of(output)) == 1
    # The picture is still a picture: none of the modes flattens it.
    assert float(gray_frames(output, 2)[0].std()) > 20


def test_sharpen_alone_keeps_the_picture_it_was_given(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4")
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, spec(source, out, [restore_step("sharpen")]), out, "clip_enhancr.mkv")

    before = gray_frames(source, 1)[0].astype(np.float32)
    after = gray_frames(output, 1)[0].astype(np.float32)

    assert float(np.abs(after - before).mean()) < 8  # same picture, a little crisper
    assert float(after.std()) > float(before.std()) * 0.9


def test_grain_actually_adds_grain(tmp_path: Path) -> None:
    still = make_clip(tmp_path / "still.mp4", pattern="flat")
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, spec(still, out, [restore_step("grain")]), out, "still_enhancr.mkv")

    frames = gray_frames(output, 4).astype(np.float32)
    # On a still source, only grain can make one frame differ from the next.
    assert float(np.abs(frames[1:] - frames[0]).mean()) > 5


def test_a_chain_runs_its_steps_in_order(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", seconds=1)
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, spec(source, out, [restore_step("sharpen"), UPSCALE, INTERPOLATE]), out, "clip_enhancr.mkv")

    assert dimensions(output) == (320, 192)
    assert frames_of(output) == frames_of(source) * 2
    assert fps_of(output) == 48


@pytest.mark.parametrize("multiplier", [3, 4])
def test_smooth_motion_can_insert_two_or_three_frames(tmp_path: Path, multiplier: int) -> None:
    source = make_clip(tmp_path / "clip.mp4")
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, spec(source, out, [{**INTERPOLATE, "multiplier": multiplier}]), out, "clip_enhancr.mkv")

    assert dimensions(output) == dimensions(source)
    assert frames_of(output) == frames_of(source) * multiplier
    assert fps_of(output) == 24 * multiplier


def test_a_tiled_upscale_matches_a_whole_frame_upscale(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(200, 120))
    out = tmp_path / "out"

    with Backend() as backend:
        whole = finishes(backend, spec(source, out / "whole", [UPSCALE]), out / "whole", "clip_enhancr.mkv")
        tiled = finishes(
            backend,
            spec(source, out / "tiled", [{**UPSCALE, "tiling": True, "tileSize": "96x96"}]),
            out / "tiled",
            "clip_enhancr.mkv",
        )

    a = gray_frames(whole, 2).astype(np.float32)
    b = gray_frames(tiled, 2).astype(np.float32)

    assert float(np.abs(a - b).mean()) < 1.5  # codec noise apart, the same picture


SOURCES = {
    "odd-dimensions": dict(size=(161, 91)),
    "portrait": dict(size=(96, 160)),
    "tiny": dict(size=(36, 20)),
    "square": dict(size=(64, 64)),
    "23.976-fps": dict(rate="24000/1001"),
    "59.94-fps": dict(rate="60000/1001", seconds=0.5),
    "10-bit": dict(video="hevc-10bit"),
    "4:2:2": dict(video="h264-422"),
    "4:4:4": dict(video="h264-444"),
    "grayscale": dict(video="gray"),
    "rgb": dict(video="rgb"),
    "matroska": dict(suffix=".mkv"),
    "webm-vp9": dict(video="vp9", suffix=".webm", audio="libopus"),
    "quicktime": dict(suffix=".mov"),
    "avi": dict(video="mpeg4", suffix=".avi", audio=None),
    "no-audio": dict(audio=None),
    "folder-with-spaces": dict(folder="mis vídeos/clip uno"),
    "unicode-path": dict(folder="vídeo ñ 测试 (1)"),
}


@pytest.mark.parametrize("name", list(SOURCES))
def test_any_video_comes_out_whole(tmp_path: Path, name: str) -> None:
    asked = {"audio": "aac", **SOURCES[name]}
    source = make_clip(tmp_path / asked.pop("folder", "") / f"clip{asked.pop('suffix', '.mp4')}", **asked)
    out = tmp_path / "out"

    with Backend() as backend:
        output = finishes(backend, upscale_spec(source, out), out, f"{source.stem}_enhancr.mkv")

    assert dimensions(output) == (source_width(source) * 2, source_height(source) * 2)
    assert frames_of(output) == frames_of(source)
    assert len(audio_of(output)) == (1 if asked.get("audio") else 0)


def source_width(source: Path) -> int:
    return dimensions(source)[0]


def source_height(source: Path) -> int:
    return dimensions(source)[1]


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


def test_a_second_job_does_not_start_while_the_gpu_is_busy(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(1280, 720), seconds=4)
    out = tmp_path / "out"

    with Backend() as backend:
        job = run_job(backend, upscale_spec(source, out))
        job.until(lambda message: message.get("type") == "job.progress")

        second = backend.request("job.run", spec=upscale_spec(source, out / "again"))
        refused = backend.reply_to(second, timeout=15)

        # The loop stays free while a render runs: other requests still answer.
        info = backend.request("system.info")
        answered = time.monotonic()
        assert backend.reply_to(info, timeout=5)["ok"] is True
        assert time.monotonic() - answered < 5

        assert job.done()["ok"] is True

    assert refused["error"]["code"] == "busy"


def test_cancelling_stops_the_render_and_leaves_nothing_behind(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(1280, 720), seconds=10)
    out = tmp_path / "out"
    # Tiles of 64 make the render slow enough to be caught in the act.
    slow = [{**UPSCALE, "tiling": True, "tileSize": "64x64"}]

    with Backend() as backend:
        job = run_job(backend, spec(source, out, slow))
        job.until(lambda message: message.get("type") == "job.progress")

        backend.request("job.cancel", jobId=job.id)
        stopped = job.until(lambda message: message.get("type") == "job.done", timeout=60)

        assert stopped["ok"] is False
        assert stopped["error"]["code"] == "cancelled"
        # The GPU is free again: the next job runs at once.
        assert run_job(backend, upscale_spec(make_clip(tmp_path / "next.mp4"), out)).done()["ok"] is True

    assert [path.name for path in out.iterdir()] == ["next_enhancr.mkv"]
    assert running_processes("VSPipe.exe", "ffmpeg.exe") == []


def test_a_backend_that_dies_takes_its_render_with_it(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4", size=(1280, 720), seconds=10)
    out = tmp_path / "out"
    slow = [{**UPSCALE, "tiling": True, "tileSize": "64x64"}]

    with Backend() as backend:
        job = run_job(backend, spec(source, out, slow))
        job.until(lambda message: message.get("type") == "job.progress")

        assert running_processes("VSPipe.exe", "ffmpeg.exe") != []
        backend.kill()  # what the app does when it quits mid-render

    deadline = time.monotonic() + 15
    while running_processes("VSPipe.exe", "ffmpeg.exe") and time.monotonic() < deadline:
        time.sleep(0.2)

    assert running_processes("VSPipe.exe", "ffmpeg.exe") == []


def test_a_job_whose_video_vanished_is_refused_with_its_name(tmp_path: Path) -> None:
    with Backend() as backend:
        request_id = backend.request("job.run", spec=upscale_spec(tmp_path / "gone.mp4", tmp_path / "out"))
        refused = backend.reply_to(request_id, timeout=15)

    assert refused["ok"] is False
    assert refused["error"]["code"] == "not-found"
    assert "gone.mp4" in refused["error"]["message"]


def test_a_name_that_is_taken_never_overwrites_an_older_render(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "clip.mp4")
    out = tmp_path / "out"

    with Backend() as backend:
        first = finishes(backend, upscale_spec(source, out), out, "clip_enhancr.mkv")
        before = first.read_bytes()
        second = finishes(backend, upscale_spec(source, out), out, "clip_enhancr-2.mkv")

    assert first.read_bytes() == before
    assert second.exists()


def test_models_list_says_which_have_an_engine(tmp_path: Path) -> None:
    with Backend() as backend:
        request_id = backend.request("models.list")
        listed = backend.reply_to(request_id, timeout=15)["result"]

    model = next(item for item in listed if item["id"] == "realesrgan-animevideo-x2")

    assert model["installed"] is True
    assert model["engineReady"] is True
    assert model["scale"] == 2
