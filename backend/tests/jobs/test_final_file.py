"""The file a finished piece of work leaves: its name, its folder, and how ffmpeg writes it."""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import TYPE_CHECKING, Any

import pytest

from pipeline.errors import PIPELINE_FAILED, BackendError
from pipeline.jobs import final_file

if TYPE_CHECKING:
    from collections.abc import Sequence

STEM = "cut_enhancr"


def test_the_file_lands_under_the_videos_name_beside_the_older_ones(tmp_path: Path) -> None:
    for taken in (f"{STEM}.mkv", f"{STEM}-2.mkv"):
        (tmp_path / taken).write_bytes(b"")

    assert final_file.target(tmp_path, "cut", "mkv") == tmp_path / f"{STEM}-3.mkv"


def test_the_folder_the_file_goes_to_is_made_for_it(tmp_path: Path) -> None:
    folder = tmp_path / "not" / "yet"

    assert final_file.target(folder, "cut", "mp4") == folder / f"{STEM}.mp4"
    assert folder.is_dir()


def test_a_folder_that_cannot_be_made_is_named(tmp_path: Path) -> None:
    blocker = tmp_path / "file"
    blocker.write_text("not a folder", encoding="utf-8")

    with pytest.raises(BackendError) as failure:
        final_file.target(blocker / "in", "cut", "mkv")

    assert failure.value.code == PIPELINE_FAILED
    assert failure.value.message.startswith(f"cannot write to the output folder {blocker / 'in'}")


def test_the_search_for_a_free_name_has_an_end(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(final_file, "MAX_NAME_TRIES", 2)
    for taken in (f"{STEM}.mkv", f"{STEM}-2.mkv"):
        (tmp_path / taken).write_bytes(b"")

    with pytest.raises(BackendError) as failure:
        final_file.target(tmp_path, "cut", "mkv")

    assert failure.value.message == f"too many files already named {STEM} in {tmp_path}"


class _Ffmpeg:
    """What one run of ffmpeg leaves: its exit code, its last line, and the file — or not."""

    def __init__(self, code: int = 0, said: str = "", writes: bool = True) -> None:
        self.code = code
        self.said = said
        self.writes = writes
        self.command: list[str] = []

    def __call__(self, command: Sequence[str], **_options: Any) -> subprocess.CompletedProcess[str]:
        self.command = list(command)
        if self.writes:
            Path(self.command[-1]).write_bytes(b"0")

        return subprocess.CompletedProcess(self.command, self.code, stdout="", stderr=self.said)


def _runtime(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(final_file.runtime, "ffmpeg_path", lambda: tmp_path / "ffmpeg.exe")
    monkeypatch.setattr(final_file.runtime, "engine_env", lambda base=None: {})


def test_ffmpeg_is_run_quietly_into_the_file_it_is_given(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _runtime(tmp_path, monkeypatch)
    ran = _Ffmpeg()
    monkeypatch.setattr(final_file.subprocess, "run", ran)
    into = tmp_path / "out.part.mkv"

    final_file.write(["-i", "pipe:0", "-f", "matroska"], into, "the export could not be written")

    assert ran.command == [
        str(tmp_path / "ffmpeg.exe"),
        "-y",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-f",
        "matroska",
        str(into),
    ]


def test_a_run_that_failed_says_its_last_complaint(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _runtime(tmp_path, monkeypatch)
    monkeypatch.setattr(final_file.subprocess, "run", _Ffmpeg(1, "Noise\nNo such filter: 'zzz'\n"))

    with pytest.raises(BackendError) as failure:
        final_file.write([], tmp_path / "out.part.mkv", "the export could not be written")

    assert failure.value.code == PIPELINE_FAILED
    assert failure.value.message == "the export could not be written — No such filter: 'zzz'"


def test_a_run_that_wrote_nothing_is_not_a_success(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _runtime(tmp_path, monkeypatch)
    monkeypatch.setattr(final_file.subprocess, "run", _Ffmpeg(writes=False))

    with pytest.raises(BackendError) as failure:
        final_file.write([], tmp_path / "out.part.mkv", "the export could not be written")

    assert failure.value.message == "the export could not be written — no output"
