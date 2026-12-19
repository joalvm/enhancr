"""A block through the request loop: accepted at once, told by its own events, one card for all.

The real loop, the real JobService and the real codec; only the work on the GPU is scripted."""

from __future__ import annotations

import threading
from typing import Any

from pipeline.errors import NOT_FOUND, BackendError
from pipeline.protocol import Channel, Progress
from support.blocks import BLOCK, a_block
from test_app import BUSY, JOB, drive, request


def test_a_block_is_accepted_at_once_and_reported_by_its_own_events() -> None:
    def block_run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        channel.send(Progress(plan["jobId"], 48, 96, 30.0, 1.6))

    messages = drive(
        [request(1, "blocks.process", block=a_block())], run=lambda *_: None, block_run=block_run
    )

    assert messages[1] == {"id": 1, "ok": True, "result": {"accepted": True}}
    assert messages[2] == {
        "type": "block.progress",
        "blockId": BLOCK,
        "frame": 48,
        "totalFrames": 96,
        "fps": 30.0,
        "etaSeconds": 1.6,
    }
    assert messages[3] == {"type": "block.done", "blockId": BLOCK, "ok": True}


def test_a_block_that_cannot_be_planned_is_refused_before_it_touches_the_card() -> None:
    def gone(requested: dict[str, Any]) -> dict[str, Any]:
        raise BackendError(NOT_FOUND, "Input video not found: gone.mp4")

    messages = drive(
        [request(1, "blocks.process", block=a_block())], run=lambda *_: None, block_plan=gone
    )

    assert messages[1] == {
        "id": 1,
        "ok": False,
        "error": {"code": "not-found", "message": "Input video not found: gone.mp4"},
    }
    assert len(messages) == 2  # nothing was started, so nothing was told


def test_a_block_that_crashed_inside_says_so_with_its_cause() -> None:
    def explode(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        raise RuntimeError("plugin exploded")

    messages = drive(
        [request(1, "blocks.process", block=a_block())], run=lambda *_: None, block_run=explode
    )

    assert messages[2] == {
        "type": "block.done",
        "blockId": BLOCK,
        "ok": False,
        "error": {"code": "internal", "message": "plugin exploded"},
    }


def test_a_block_waits_while_a_job_of_the_queue_holds_the_card() -> None:
    release = threading.Event()

    def job_holds(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        release.wait(5)

    # Time is the subject: the block must be asked for while the job still runs.
    threading.Timer(0.2, release.set).start()
    messages = drive(
        [
            request(1, "job.run", spec={"id": JOB, "steps": [{"kind": "upscale"}]}),
            request(2, "blocks.process", block=a_block()),
        ],
        run=job_holds,
    )

    assert messages[1] == {"id": 1, "ok": True, "result": {"accepted": True}}
    assert messages[2] == {"id": 2, "ok": False, "error": {"code": "busy", "message": BUSY}}


def test_a_job_of_the_queue_waits_while_a_block_holds_the_card() -> None:
    release = threading.Event()

    def block_holds(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        release.wait(5)

    threading.Timer(0.2, release.set).start()
    messages = drive(
        [
            request(1, "blocks.process", block=a_block()),
            request(2, "job.run", spec={"id": JOB, "steps": [{"kind": "upscale"}]}),
        ],
        run=lambda *_: None,
        block_run=block_holds,
    )

    assert messages[1] == {"id": 1, "ok": True, "result": {"accepted": True}}
    assert messages[2] == {"id": 2, "ok": False, "error": {"code": "busy", "message": BUSY}}
    assert messages[3] == {"type": "block.done", "blockId": BLOCK, "ok": True}


def test_shutting_the_app_down_stops_the_block_that_was_being_made() -> None:
    seen: list[bool] = []

    def block_run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        seen.append(cancel.wait(5))

    messages = drive(
        [request(1, "blocks.process", block=a_block()), request(2, "shutdown")],
        run=lambda *_: None,
        block_run=block_run,
    )

    assert seen == [True]
    assert {"id": 2, "ok": True} in messages
