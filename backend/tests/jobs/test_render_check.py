"""When a render counts as done — the rule that turns half a video into a failure."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from pipeline.errors import BackendError
from pipeline.jobs.render_check import check_render

if TYPE_CHECKING:
    from pathlib import Path


@pytest.fixture
def file(tmp_path: Path) -> Path:
    made = tmp_path / "render.part.mkv"
    made.write_bytes(b"0" * 16)

    return made


def test_both_processes_done_and_every_frame_written_is_a_render(
    tmp_path: Path, file: Path
) -> None:
    check_render(0, 0, 146, 146, (file,))


def test_a_vspipe_that_died_halfway_is_a_failure_even_if_ffmpeg_was_happy(
    tmp_path: Path, file: Path
) -> None:
    with pytest.raises(BackendError) as failure:
        check_render(1, 0, 73, 146, (file,))

    assert failure.value.code == "pipeline-failed"
    assert "VSPipe exited with code 1" in failure.value.message


def test_a_short_render_is_a_failure_even_when_both_exit_codes_are_zero(
    tmp_path: Path, file: Path
) -> None:
    # The pipe hides the cause: VSPipe closes early, ffmpeg sees a clean end of input.
    with pytest.raises(BackendError) as failure:
        check_render(0, 0, 73, 146, (file,))

    assert "73 of 146 frames" in failure.value.message


def test_a_render_that_never_reported_its_tally_is_a_failure(tmp_path: Path, file: Path) -> None:
    with pytest.raises(BackendError) as failure:
        check_render(0, 0, None, 146, (file,))

    assert "0 of 146 frames" in failure.value.message


def test_an_ffmpeg_failure_is_reported_with_its_code(tmp_path: Path, file: Path) -> None:
    with pytest.raises(BackendError) as failure:
        check_render(0, 3199971767, 146, 146, (file,))

    assert "3199971767" in failure.value.message


def test_an_empty_or_missing_file_is_not_a_render(tmp_path: Path, file: Path) -> None:
    file.write_bytes(b"")

    with pytest.raises(BackendError) as failure:
        check_render(0, 0, 146, 146, (file,))

    assert "wrote nothing" in failure.value.message

    with pytest.raises(BackendError):
        check_render(0, 0, 146, 146, (tmp_path / "never-written.mkv",))


def test_a_leg_that_writes_a_file_and_its_copy_is_done_once_both_are_there(
    tmp_path: Path, file: Path
) -> None:
    copy = tmp_path / "render.copy.mkv"
    copy.write_bytes(b"0" * 16)

    check_render(0, 0, 146, 146, (file, copy))


def test_a_copy_that_never_came_leaves_the_render_undone_and_is_named(
    tmp_path: Path, file: Path
) -> None:
    never = tmp_path / "never-written.copy.mkv"

    with pytest.raises(BackendError) as failure:
        check_render(0, 0, 146, 146, (file, never))

    assert failure.value.code == "pipeline-failed"
    assert failure.value.message == "ffmpeg wrote nothing to never-written.copy.mkv"
