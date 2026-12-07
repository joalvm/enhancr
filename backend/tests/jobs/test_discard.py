"""Taking a work's folder away: again while a stopped render still holds it, never in silence."""

from __future__ import annotations

import shutil
from typing import TYPE_CHECKING, Any

from pipeline.jobs import workspaces
from pipeline.protocol import Log

if TYPE_CHECKING:
    from pathlib import Path


class Channel:
    """Where the work's lines go, kept instead of written."""

    def __init__(self) -> None:
        self.sent: list[Any] = []

    def send(self, message: Any) -> None:
        self.sent.append(message)


HELD = PermissionError(
    32, "The process cannot access the file because it is being used by another process"
)


def test_the_folder_is_gone_once_nothing_holds_it(tmp_path: Path) -> None:
    (tmp_path / "plan.json").write_text("{}", encoding="utf-8")
    channel = Channel()

    workspaces.discard(tmp_path, "job", channel)

    assert not tmp_path.exists()
    assert channel.sent == []


def test_a_folder_a_stopped_render_still_holds_is_tried_again(tmp_path: Path, monkeypatch) -> None:
    (tmp_path / "plan.json").write_text("{}", encoding="utf-8")
    real = shutil.rmtree
    tries: list[Path] = []

    def held_for_an_instant(path: Path, *args: Any, **kwargs: Any) -> None:
        tries.append(path)

        if len(tries) < 3:
            raise HELD

        real(path, *args, **kwargs)

    monkeypatch.setattr(workspaces.shutil, "rmtree", held_for_an_instant)
    monkeypatch.setattr(workspaces, "DISCARD_WAIT_SECONDS", 0)
    channel = Channel()

    workspaces.discard(tmp_path, "job", channel)

    assert len(tries) == 3
    assert not tmp_path.exists()
    assert channel.sent == []


def test_a_folder_that_will_not_go_is_said_out_loud(tmp_path: Path, monkeypatch) -> None:
    def never_let_go(*args: Any, **kwargs: Any) -> None:
        raise HELD

    monkeypatch.setattr(workspaces.shutil, "rmtree", never_let_go)
    monkeypatch.setattr(workspaces, "DISCARD_WAIT_SECONDS", 0)
    channel = Channel()

    workspaces.discard(tmp_path, "job", channel)

    assert tmp_path.exists()
    assert [type(line) for line in channel.sent] == [Log]
    assert str(tmp_path) in channel.sent[0].line
