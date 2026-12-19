"""The one failure a render's log can name: the GPU ran out of memory."""

from __future__ import annotations

import io
import shutil
import threading
from typing import TYPE_CHECKING, Any

import pytest

from pipeline.errors import GPU_MEMORY, PIPELINE_FAILED, BackendError
from pipeline.jobs import pipe_run
from pipeline.jobs.memory_watch import MemoryWatch
from pipeline.jobs.render_check import check_render, vspipe_failure
from pipeline.jobs.stream import RenderContext, render_stream
from pipeline.protocol import Channel
from pipeline.render.legs import Leg

if TYPE_CHECKING:
    from pathlib import Path

# What this stack printed on a GeForce RTX 3060 Ti (8 GB) interpolating 4K with 16 streams.
THE_8_GB_LINE = (
    "vapoursynth.Error: operator (): 'cudaMallocHost(&h_data.data, size)' failed: out of memory"
)


@pytest.fixture
def file(tmp_path: Path) -> Path:
    made = tmp_path / "render.part.mkv"
    made.write_bytes(b"0" * 16)

    return made


@pytest.mark.parametrize(
    "line",
    [
        THE_8_GB_LINE,
        "CUDA out of memory. Tried to allocate 2.00 GiB",
        "torch.cuda.OutOfMemoryError: CUDA out of memory",
        "[TensorRT-RTX] ERROR: 1: Internal Error (OUT OF MEMORY) in function MemoryPoolCreator",
        "CUDA failure 2: cudaErrorMemoryAllocation",
        "cuMemCreate returned CUDA_ERROR_OUT_OF_MEMORY",
    ],
)
def test_a_line_saying_memory_ran_out_is_a_mark_whatever_its_case(line: str) -> None:
    watch = MemoryWatch()

    watch.feed(line)

    assert watch.exhausted


@pytest.mark.parametrize(
    "line",
    [
        "Rendering frame 120/288 using 0.56 fps (41.7%)",
        "Script evaluation done in 7.15 seconds",
        "Engine loaded, using 2048 MiB of device memory",
    ],
)
def test_progress_and_memory_reports_are_not_a_mark(line: str) -> None:
    watch = MemoryWatch()

    watch.feed(line)

    assert not watch.exhausted


def test_the_mark_stays_seen_past_the_lines_that_follow() -> None:
    watch = MemoryWatch()
    watch.feed("CUDA out of memory")

    watch.feed("Rendering frame 1/2 using 0.00 fps (50.0%)")

    assert watch.exhausted


def test_a_failed_vspipe_that_warned_of_memory_fails_as_gpu_memory() -> None:
    failure = vspipe_failure(1, True)

    assert failure.code == GPU_MEMORY
    assert "ran out of memory" in failure.message


def test_a_failed_vspipe_with_no_mark_keeps_the_plain_failure() -> None:
    failure = vspipe_failure(1, False)

    assert failure.code == PIPELINE_FAILED
    assert "the cause is in the log" in failure.message


def test_a_whole_render_with_a_memory_warning_still_counts(tmp_path: Path, file: Path) -> None:
    # Engines can warn and recover: only a VSPipe that died is blamed on memory.
    check_render(0, 0, 146, 146, (file,), out_of_memory=True)


def test_an_ffmpeg_failure_is_not_blamed_on_the_gpu(tmp_path: Path, file: Path) -> None:
    with pytest.raises(BackendError) as failure:
        check_render(0, 3199971767, 146, 146, (file,), out_of_memory=True)

    assert failure.value.code == PIPELINE_FAILED


def _vspipe_that_already_died_saying(stderr: str) -> type:
    class _Vspipe:
        """VSPipe as the render finds it: no live process, only the log it left behind."""

        def __init__(self, _command: list[str], **_options: Any) -> None:
            self.stderr = io.StringIO(stderr)
            self.stdout = None
            self.pid = 0  # nothing to tie to the job object — and it already exited anyway

        def poll(self) -> int:
            return 1

        def wait(self) -> int:
            return 1

    return _Vspipe


@pytest.mark.parametrize(
    ("stderr", "code"),
    [
        (f"Script evaluation failed:\n{THE_8_GB_LINE}\n", GPU_MEMORY),
        ("Script evaluation failed:\nUnrecognized keyword: foo\n", PIPELINE_FAILED),
    ],
)
def test_a_render_that_could_not_start_is_named_after_what_vspipe_said(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, stderr: str, code: str
) -> None:
    monkeypatch.setattr(pipe_run.runtime, "vspipe_path", lambda: tmp_path / "VSPipe.exe")
    monkeypatch.setattr(pipe_run.subprocess, "Popen", _vspipe_that_already_died_saying(stderr))
    ctx = RenderContext(
        plan={"jobId": "job"},
        legs=[Leg([], saved=False)],
        workspace=tmp_path,
        part=tmp_path / "out.part.mkv",
        channel=Channel(io.StringIO()),
        cancel=threading.Event(),
        disk_free=shutil.disk_usage,
    )

    with pytest.raises(BackendError) as failure:
        render_stream(ctx)

    assert failure.value.code == code
    assert failure.value.message.startswith("the render could not start")
    assert ("ran out of memory" in failure.value.message) is (code == GPU_MEMORY)
