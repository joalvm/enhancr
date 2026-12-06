"""A job's folder names the process that opened it, so a dead backend's can be told apart."""

from __future__ import annotations

import os
import shutil
import tempfile
from typing import TYPE_CHECKING, Any

import pytest

from pipeline.jobs.workspaces import PREFIX, Swept, open_workspace, sweep, sweep_orphans
from support.process import blocked_python

if TYPE_CHECKING:
    from pathlib import Path


@pytest.fixture
def root(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """The temp dir as far as this test is concerned."""
    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path))

    return tmp_path


def job_folder(root: Path, name: str) -> Path:
    """What an interrupted job leaves: its folder with a saved pass inside."""
    folder = root / name
    folder.mkdir()
    (folder / "pass-1.mkv").write_bytes(b"0" * 16)

    return folder


def nobody(_: int) -> bool:
    return False


def only_eight(pid: int) -> bool:
    return pid == 8


def test_a_new_folder_names_the_process_that_opens_it(root: Path) -> None:
    folder = open_workspace()

    assert folder.parent == root
    assert folder.name.startswith(f"{PREFIX}{os.getpid()}-")
    assert list(folder.iterdir()) == []


def test_the_sweep_takes_what_a_dead_process_left_and_spares_a_live_one(root: Path) -> None:
    dead = job_folder(root, "enhancr-7-abc")
    live = job_folder(root, "enhancr-8-def")

    swept = sweep(root, only_eight)

    assert swept == Swept(removed=1, stuck=0)
    assert not dead.exists()
    assert live.exists()


def test_the_sweep_leaves_what_names_no_process(root: Path) -> None:
    """From before folders named their process, nobody can say a folder is unused."""
    old = job_folder(root, "enhancr-abc123")
    elsewhere = job_folder(root, "other-7-abc")
    loose = root / "enhancr-9-a-file"
    loose.write_bytes(b"")

    assert sweep(root, nobody) == Swept(removed=0, stuck=0)
    assert old.exists()
    assert elsewhere.exists()
    assert loose.exists()


def test_what_the_sweep_cannot_remove_is_counted_and_tried_next_start(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    held = job_folder(root, "enhancr-7-abc")

    def refuse(*_: Any, **__: Any) -> None:
        raise PermissionError(32, "The process cannot access the file because it is being used")

    monkeypatch.setattr(shutil, "rmtree", refuse)

    assert sweep(root, nobody) == Swept(removed=0, stuck=1)
    assert held.exists()


def test_the_sweep_at_start_spares_a_live_backend_and_takes_its_own_recycled_id(root: Path) -> None:
    gone = job_folder(root, "enhancr-999999997-abc")
    recycled = job_folder(root, f"enhancr-{os.getpid()}-abc")

    # No job runs yet: a folder under this very id came from a dead backend that had the id first.
    with blocked_python() as other:
        live = job_folder(root, f"enhancr-{other.pid}-abc")

        try:
            assert sweep_orphans(root) == Swept(removed=2, stuck=0)
        finally:
            other.kill()

        assert live.exists()

    assert not gone.exists()
    assert not recycled.exists()


def test_nothing_to_sweep_sweeps_nothing(root: Path) -> None:
    assert sweep_orphans(root) == Swept(removed=0, stuck=0)
