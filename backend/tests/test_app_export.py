"""An export through the request loop: accepted at once, told as its own, stopped on demand.

The real loop, the real JobService and the real codec, driven line by line with scripted runners —
only the composing itself is left out, as in `test_app.py`."""

from __future__ import annotations

import threading
from typing import TYPE_CHECKING, Any

from pipeline import errors
from pipeline.errors import BackendError
from pipeline.protocol import Channel, Progress, Stage
from test_app import BUSY, EXPORT, an_export, drive, job, nothing, request

if TYPE_CHECKING:
    from pathlib import Path


def test_an_export_is_accepted_at_once_and_told_as_its_own(tmp_path: Path) -> None:
    written = tmp_path / "cut_enhancr.mkv"
    written.write_bytes(b"01234")

    def run_export(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> Path:
        channel.send(Stage(plan["jobId"], "render", "Composing"))
        channel.send(Progress(plan["jobId"], 48, 96, 12.5, 4.0))
        return written

    messages = drive(
        [request(1, "export.run", export=an_export())], run=nothing, export_run=run_export
    )

    assert messages[1] == {"id": 1, "ok": True, "result": {"accepted": True}}
    assert messages[2] == {
        "type": "export.stage",
        "exportId": EXPORT,
        "stage": "render",
        "label": "Composing",
    }
    assert messages[3] == {
        "type": "export.progress",
        "exportId": EXPORT,
        "frame": 48,
        "totalFrames": 96,
        "fps": 12.5,
        "etaSeconds": 4.0,
    }
    assert messages[4] == {
        "type": "export.done",
        "exportId": EXPORT,
        "ok": True,
        "output": {"path": str(written), "bytes": 5},
    }


def test_cancelling_an_export_reaches_it_and_nothing_of_it_is_told_as_a_jobs() -> None:
    seen: list[bool] = []

    def run_export(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        seen.append(cancel.wait(5))
        raise BackendError(errors.CANCELLED, "Cancelled by the user")

    messages = drive(
        [
            request(1, "export.run", export=an_export()),
            request(2, "export.cancel", exportId=EXPORT),
        ],
        run=nothing,
        export_run=run_export,
    )

    assert seen == [True]
    assert messages[2] == {"id": 2, "ok": True, "result": {"cancelled": True}}
    assert messages[3] == {
        "type": "export.done",
        "exportId": EXPORT,
        "ok": False,
        "error": {"code": "cancelled", "message": "Cancelled by the user"},
    }
    assert not any("jobId" in message for message in messages)


def test_an_export_waits_for_its_turn_on_the_card_like_any_other_work() -> None:
    started: list[str] = []
    release = threading.Event()

    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        started.append("job")
        release.wait(5)

    def run_export(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        started.append("export")

    threading.Timer(0.2, release.set).start()
    messages = drive(
        [request(1, "job.run", spec=job()), request(2, "export.run", export=an_export())],
        run=run,
        export_run=run_export,
    )

    assert started == ["job"]
    assert messages[2] == {"id": 2, "ok": False, "error": {"code": "busy", "message": BUSY}}


def test_an_export_asked_wrong_is_refused_before_anything_starts() -> None:
    messages = drive(
        [request(1, "export.run", export=an_export(project={"tracks": []}))],
        run=nothing,
    )

    assert messages[1] == {
        "id": 1,
        "ok": False,
        "error": {"code": "bad-request", "message": "The project has no clips to export"},
    }
    assert not any(message.get("type") == "export.done" for message in messages)


def test_shutdown_stops_a_running_export() -> None:
    seen: list[bool] = []

    def run_export(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        seen.append(cancel.wait(5))

    messages = drive(
        [request(1, "export.run", export=an_export()), request(2, "shutdown")],
        run=nothing,
        export_run=run_export,
    )

    assert seen == [True]
    assert {"id": 2, "ok": True} in messages
