"""One run of the pipe: the clip is built by the script the run was given."""

from __future__ import annotations

import io
import threading
from typing import TYPE_CHECKING, Any, ClassVar

import pytest

from pipeline.errors import PIPELINE_FAILED, BackendError
from pipeline.jobs import pipe_run
from pipeline.jobs.pipe_run import PipeRun, run_pipe
from pipeline.jobs.tally import Tally
from pipeline.processes.tree import ProcessTree
from pipeline.protocol import Channel

if TYPE_CHECKING:
    from pathlib import Path

    from pipeline.jobs.progress import Info


class _DeadVspipe:
    """VSPipe as a run finds a script that cannot even start: a log and an exit code."""

    started: ClassVar[list[list[str]]] = []

    def __init__(self, command: list[str], **_options: Any) -> None:
        type(self).started.append(command)
        self.stderr = io.StringIO("Script evaluation failed:\nUnrecognized keyword: foo\n")
        self.stdout = None
        self.pid = 0  # nothing to tie to the job object — and it already exited anyway

    def poll(self) -> int:
        return 1

    def wait(self) -> int:
        return 1


def _encode(_info: Info) -> tuple[list[str], str]:
    return ["ffmpeg"], "hevc"


def _run(tmp_path: Path, **given: Any) -> PipeRun:
    given_fields: dict[str, Any] = {
        "plan_path": tmp_path / "canvas.json",
        "files": (),
        "encode": _encode,
        "tally": Tally([1]),
        "index": 0,
        "sink": (Channel(io.StringIO()), "export"),
        "cancel": threading.Event(),
    }
    return PipeRun(**{**given_fields, **given})


def _start(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, run: PipeRun) -> None:
    monkeypatch.setattr(pipe_run.runtime, "vspipe_path", lambda: tmp_path / "VSPipe.exe")
    monkeypatch.setattr(pipe_run.subprocess, "Popen", _DeadVspipe)
    tree = ProcessTree()

    try:
        with pytest.raises(BackendError) as failure:
            run_pipe(run, tree)
    finally:
        tree.close()

    assert failure.value.code == PIPELINE_FAILED


def test_the_run_builds_its_clip_with_the_script_it_was_given(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    canvas = tmp_path / "canvas.py"

    _start(tmp_path, monkeypatch, _run(tmp_path, script=canvas))

    assert _DeadVspipe.started[-1][-2] == str(canvas)


def test_a_run_that_names_no_script_builds_its_clip_with_the_chain(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _start(tmp_path, monkeypatch, _run(tmp_path))

    assert _DeadVspipe.started[-1][-2] == str(pipe_run.CHAIN_SCRIPT)
