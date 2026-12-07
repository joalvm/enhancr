"""A pass that will not fit on the disk is named before the disk is full."""

from __future__ import annotations

import io
import threading
from typing import TYPE_CHECKING, Any

import pytest

from pipeline.errors import CANCELLED, DISK_SPACE, PIPELINE_FAILED, BackendError
from pipeline.jobs.disk_room import (
    MEBIBYTE,
    MIN_FRAMES,
    DiskWatch,
    SavedPass,
    overflows,
    projected,
    said,
    shortfall,
    taken,
)
from pipeline.jobs.pipe_run import PipeRun, run_pipe
from pipeline.jobs.render_check import check_render
from pipeline.jobs.tally import Tally
from pipeline.protocol import Channel

if TYPE_CHECKING:
    from collections.abc import Callable
    from pathlib import Path

# What VSPipe says about a clip of 48 frames, then that it wrote them all.
SCRIPT = (
    'enhancr:{"frames": 48, "width": 320, "height": 192, "fpsNum": 24, "fpsDen": 1, '
    '"format": "YUV420P8", "matrix": "709", "transfer": 1, "primaries": 1, "range": 1}\n'
    "Script evaluation done in 2.30 seconds\n"
    "Frame: 24/48 (50.0%)\n"
    "Output 48 frames in 4.80 seconds (10.00 fps)\n"
)


def _block(frame: int, mebibytes: int) -> str:
    """One block of ffmpeg's account: the frames it took and the bytes it wrote, at one moment."""
    return (
        f"frame={frame}\nfps=48.00\nbitrate=  96.0kbits/s\ntotal_size={mebibytes * MEBIBYTE}\n"
        "out_time_us=500000\nout_time=00:00:00.500000\ndup_frames=0\ndrop_frames=0\nspeed=2.00x\n"
    )


def _account(path: Path, *blocks: str) -> Path:
    path.write_text("".join(f"{block}progress=continue\n" for block in blocks), encoding="ascii")

    return path


@pytest.mark.parametrize(
    "line",
    [
        "av_interleaved_write_frame(): No space left on device",
        "Error opening output file: not enough space",
        "Could not write header: NO SPACE LEFT ON DEVICE",
    ],
)
def test_a_line_saying_the_disk_ran_out_is_a_mark_whatever_its_case(line: str) -> None:
    watch = DiskWatch()

    watch.feed(line)

    assert watch.full


@pytest.mark.parametrize(
    "line",
    [
        "frame=   42 fps= 12.0 q=-0.0 size=    1024KiB time=00:00:01.75",
        "Script evaluation done in 2.32 seconds",
        "Engine loaded, using 2048 MiB of device memory",
    ],
)
def test_progress_and_engine_reports_are_not_a_mark(line: str) -> None:
    watch = DiskWatch()

    watch.feed(line)

    assert not watch.full


def test_the_account_is_read_from_its_last_whole_block(tmp_path: Path) -> None:
    account = _account(tmp_path / "leg-0.progress", _block(0, 0), _block(12, 6), _block(40, 20))

    assert taken(account) == (40, 20 * MEBIBYTE)


def test_a_block_still_being_written_is_not_read(tmp_path: Path) -> None:
    account = _account(tmp_path / "leg-0.progress", _block(12, 6))
    account.write_text(
        account.read_text(encoding="ascii") + "frame=60\ntotal_size=3", encoding="ascii"
    )

    assert taken(account) == (12, 6 * MEBIBYTE)


def test_an_account_longer_than_what_is_read_still_gives_its_last_block(tmp_path: Path) -> None:
    account = _account(
        tmp_path / "leg-0.progress", *[_block(tick, tick) for tick in range(400)], _block(900, 450)
    )

    assert taken(account) == (900, 450 * MEBIBYTE)


def test_no_account_yet_is_no_account(tmp_path: Path) -> None:
    assert taken(tmp_path / "leg-0.progress") is None


def test_the_pass_is_judged_by_the_rhythm_of_its_first_dozen_frames() -> None:
    assert projected(12 * MEBIBYTE, 12, 1200) == 1200 * MEBIBYTE


def test_a_pass_too_young_to_judge_projects_nothing() -> None:
    assert projected(11 * MEBIBYTE, MIN_FRAMES - 1, 1200) is None


def test_a_pass_that_is_written_projects_nothing() -> None:
    assert projected(48 * MEBIBYTE, 48, 48) is None


def test_a_pass_that_needs_more_than_the_disk_has_left_does_not_fit() -> None:
    # 50 MiB on the disk already, 150 still to write, 100 left.
    assert overflows(200 * MEBIBYTE, 50 * MEBIBYTE, 100 * MEBIBYTE)


def test_a_pass_that_uses_exactly_what_is_left_fits() -> None:
    assert not overflows(200 * MEBIBYTE, 50 * MEBIBYTE, 150 * MEBIBYTE)


def test_the_verdict_says_what_the_pass_still_needs_and_what_the_disk_has() -> None:
    verdict = said(200 * MEBIBYTE, 50 * MEBIBYTE, 100 * MEBIBYTE)

    assert "150 MB" in verdict
    assert "100 MB" in verdict


class _Disk:
    def __init__(self, free: int) -> None:
        self.free = free


def _no_disk(path: Path) -> _Disk:
    raise OSError(f"{path} is not on any disk")


def _pass(blocks: str, free: Callable[[Path], _Disk], tmp_path: Path) -> SavedPass:
    """A saved pass whose account already says what `blocks` says, on a disk `free` tells of."""
    return SavedPass(_account(tmp_path / "leg-0.progress", blocks), free)


def test_a_pass_halfway_that_will_outgrow_the_disk_is_named(tmp_path: Path) -> None:
    # 24 of 48 frames have taken 12 MiB: as much again to write, and nothing left to write it on.
    verdict = shortfall(_pass(_block(24, 12), lambda path: _Disk(0), tmp_path), 48)

    assert verdict == "the pass still needs about 12 MB and the disk has 0 MB left"


def test_a_pass_that_fits_is_not_named(tmp_path: Path) -> None:
    def room(path: Path) -> _Disk:
        return _Disk(12 * MEBIBYTE)

    assert shortfall(_pass(_block(24, 12), room, tmp_path), 48) is None


def test_a_pass_too_young_to_judge_is_not_named(tmp_path: Path) -> None:
    assert shortfall(_pass(_block(6, 3), lambda path: _Disk(0), tmp_path), 48) is None


def test_a_disk_that_cannot_be_asked_does_not_decide(tmp_path: Path) -> None:
    assert shortfall(_pass(_block(24, 12), _no_disk, tmp_path), 48) is None


def test_an_ffmpeg_that_died_on_a_full_disk_fails_as_disk_space(tmp_path: Path) -> None:
    made = tmp_path / "pass-0.mkv"
    made.write_bytes(b"0" * 16)

    with pytest.raises(BackendError) as failure:
        check_render(0, 1, None, 146, (made,), disk_full=True)

    assert failure.value.code == DISK_SPACE


def test_an_ffmpeg_that_died_of_something_else_keeps_the_plain_failure(tmp_path: Path) -> None:
    made = tmp_path / "pass-0.mkv"
    made.write_bytes(b"0" * 16)

    with pytest.raises(BackendError) as failure:
        check_render(0, 1, None, 146, (made,))

    assert failure.value.code == PIPELINE_FAILED


class _Process:
    def __init__(self, held: _Processes, said: str) -> None:
        self._held = held
        self.stderr = io.StringIO(said)
        self.stdout = None

    def poll(self) -> int | None:
        return 0 if self._held.closed else None

    def wait(self) -> int:
        return 0


class _Processes:
    """The render's processes and the tree that holds them, as far as a run needs them: VSPipe
    says its script, ffmpeg says nothing, and neither leaves until the tree closes."""

    def __init__(self) -> None:
        self.closed = False

    def add(self, process: object) -> None:
        del process

    def close(self) -> None:
        self.closed = True

    def start(self, command: list[str], **_options: Any) -> _Process:
        return _Process(self, SCRIPT if command[0].endswith("VSPipe.exe") else "")


def _run(account: Path, free: Callable[[Path], _Disk], cancel: threading.Event) -> PipeRun:
    return PipeRun(
        account.with_name("leg-0.json"),
        (account.with_name("pass-0.mkv"),),
        lambda info: (["ffmpeg"], "h264"),
        Tally([1, 1]),
        0,
        (Channel(io.StringIO()), "job"),
        cancel,
        SavedPass(account, free),
    )


def _held(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Any:
    """The render's processes, faked where the run starts them."""
    monkeypatch.setattr("pipeline.runtime.vspipe_path", lambda: tmp_path / "VSPipe.exe")
    monkeypatch.setattr("pipeline.runtime.ffmpeg_path", lambda: tmp_path / "ffmpeg.exe")
    held = _Processes()
    monkeypatch.setattr("pipeline.jobs.pipe_run.subprocess.Popen", held.start)

    return held


def test_a_pass_that_will_not_fit_stops_the_leg_and_is_named_disk_space(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    held = _held(monkeypatch, tmp_path)
    account = _account(tmp_path / "leg-0.progress", _block(24, 12))
    run = _run(account, lambda path: _Disk(0), threading.Event())

    with pytest.raises(BackendError) as failure:
        run_pipe(run, held)

    assert failure.value.code == DISK_SPACE
    assert "needs about 12 MB" in failure.value.message
    assert held.closed is True


def test_a_pass_that_fits_is_left_alone(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    held = _held(monkeypatch, tmp_path)
    account = _account(tmp_path / "leg-0.progress", _block(24, 12))
    cancel = threading.Event()
    timer = threading.Timer(1.5, cancel.set)  # past the second look at the disk
    timer.start()
    run = _run(account, lambda path: _Disk(12 * MEBIBYTE), cancel)

    with pytest.raises(BackendError) as failure:
        run_pipe(run, held)

    timer.cancel()
    assert failure.value.code == CANCELLED
