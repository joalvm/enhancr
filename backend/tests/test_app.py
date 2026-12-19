"""The request loop, driven line by line with scripted runners.

What crosses the stdio boundary, in which order — with the real loop, the
real JobService and the real codec; only the work on the GPU is scripted."""

from __future__ import annotations

import io
import json
import threading
from typing import Any

from pipeline import errors
from pipeline.app import Backend, serve
from pipeline.errors import BackendError
from pipeline.jobs.render_channel import RenderChannel
from pipeline.jobs.service import GpuClaim, JobPlanner, JobRunner, JobService
from pipeline.protocol import PROTOCOL_VERSION, Channel, Progress

JOB = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"
BLOCK = "11111111-2222-4333-8444-555555555555"
EXPORT = "22222222-2222-4333-8444-555555555555"
BUSY = "The GPU is busy with other work — it finishes first"


def accept(spec: dict[str, Any]) -> dict[str, Any]:
    if not spec.get("steps"):
        raise BackendError(errors.BAD_REQUEST, "The job has no steps")

    return {"jobId": spec["id"]}


def accept_block(request: dict[str, Any]) -> dict[str, Any]:
    return {"jobId": request["id"]}


def accept_export(asked: dict[str, Any]) -> dict[str, Any]:
    if not asked["project"].get("tracks"):
        raise BackendError(errors.BAD_REQUEST, "The project has no clips to export")

    return {"jobId": asked["id"]}


def refuse_build(*_: Any) -> None:
    raise AssertionError("no test here builds an engine")


def nothing(*_: Any) -> None:
    """Work on the GPU that takes no time and leaves no file."""


def exports_of(channel: Channel, run: JobRunner, plan: JobPlanner, claim: GpuClaim) -> JobService:
    return JobService(RenderChannel(channel, "export"), run, plan, claim=claim)


def wired(channel: Channel, run: JobRunner, plan: JobPlanner = accept) -> Backend:
    """The backend as the app starts it: the queue's service and the projects', on the one card."""
    claim = GpuClaim()

    return Backend(
        channel,
        JobService(channel, run, plan, claim=claim),
        JobService(RenderChannel(channel, "block"), nothing, accept_block, claim=claim),
        exports_of(channel, nothing, accept_export, claim),
        build_engine=refuse_build,
    )


def drive(
    lines: list[dict[str, Any]],
    run: JobRunner,
    plan: JobPlanner = accept,
    *,
    block_run: JobRunner = nothing,
    block_plan: JobPlanner = accept_block,
    export_run: JobRunner = nothing,
    export_plan: JobPlanner = accept_export,
) -> list[dict[str, Any]]:
    out = io.StringIO()
    stdin = io.StringIO("".join(json.dumps(line) + "\n" for line in lines))
    channel = Channel(out)
    claim = GpuClaim()
    backend = Backend(
        channel,
        JobService(channel, run, plan, claim=claim),
        JobService(RenderChannel(channel, "block"), block_run, block_plan, claim=claim),
        exports_of(channel, export_run, export_plan, claim),
        build_engine=refuse_build,
    )

    code = serve(stdin, channel, backend)

    assert code == 0
    return [json.loads(line) for line in out.getvalue().splitlines()]


def request(request_id: int, cmd: str, **payload: Any) -> dict[str, Any]:
    return {"id": request_id, "cmd": cmd, "payload": payload}


def job(**overrides: Any) -> dict[str, Any]:
    return {"id": JOB, "steps": [{"kind": "upscale"}], **overrides}


def block(**overrides: Any) -> dict[str, Any]:
    return {"id": BLOCK, **overrides}


def an_export(**overrides: Any) -> dict[str, Any]:
    return {"id": EXPORT, "project": {"tracks": [{"kind": "video", "clips": [{}]}]}, **overrides}


def finished(messages: list[dict[str, Any]], kind: str) -> dict[str, Any]:
    return next(message for message in messages if message.get("type") == kind)


def test_announces_the_protocol_before_anything_else() -> None:
    messages = drive([], run=lambda plan, channel, cancel: None)

    assert messages[0] == {"type": "ready", "protocol": PROTOCOL_VERSION}


def test_a_job_is_accepted_at_once_and_reported_by_events() -> None:
    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        channel.send(Progress(plan["jobId"], 50, 100, 12.5, 4.0))

    messages = drive([request(1, "job.run", spec=job())], run=run)

    assert messages[1] == {"id": 1, "ok": True, "result": {"accepted": True}}
    assert messages[2] == {
        "type": "job.progress",
        "jobId": JOB,
        "frame": 50,
        "totalFrames": 100,
        "fps": 12.5,
        "etaSeconds": 4.0,
    }
    assert messages[3] == {"type": "job.done", "jobId": JOB, "ok": True}


def test_a_malformed_job_is_refused_before_anything_starts() -> None:
    messages = drive([request(1, "job.run", spec=job(steps=[]))], run=lambda *_: None)

    assert messages[1] == {
        "id": 1,
        "ok": False,
        "error": {"code": "bad-request", "message": "The job has no steps"},
    }
    assert not any(message.get("type") == "job.done" for message in messages)


def test_the_gpu_serves_one_job_at_a_time() -> None:
    started: list[bool] = []
    release = threading.Event()

    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        started.append(True)
        release.wait(5)

    # Time is the subject: the second request must arrive while the first job still runs.
    threading.Timer(0.2, release.set).start()
    messages = drive(
        [
            request(1, "job.run", spec=job()),
            request(
                2, "job.run", spec={"id": "11111111-2222-4333-8444-555555555555", "steps": [{}]}
            ),
        ],
        run=run,
    )

    assert started == [True]
    assert messages[1] == {"id": 1, "ok": True, "result": {"accepted": True}}
    assert messages[2] == {"id": 2, "ok": False, "error": {"code": "busy", "message": BUSY}}


def test_cancel_reaches_the_running_job() -> None:
    seen: list[bool] = []

    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        seen.append(cancel.wait(5))
        if cancel.is_set():
            raise BackendError(errors.CANCELLED, "Cancelled by the user")

    messages = drive(
        [request(1, "job.run", spec=job()), request(2, "job.cancel", jobId=JOB)],
        run=run,
    )

    assert seen == [True]
    assert messages[2] == {"id": 2, "ok": True, "result": {"cancelled": True}}
    assert messages[3] == {
        "type": "job.done",
        "jobId": JOB,
        "ok": False,
        "error": {"code": "cancelled", "message": "Cancelled by the user"},
    }


def test_cancelling_a_job_that_is_not_running_is_not_an_error() -> None:
    messages = drive([request(1, "job.cancel", jobId=JOB)], run=lambda *_: None)

    assert messages[1] == {"id": 1, "ok": True, "result": {"cancelled": False}}


def test_a_crash_inside_a_job_is_reported_with_its_cause() -> None:
    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        raise RuntimeError("plugin exploded")

    messages = drive([request(1, "job.run", spec=job())], run=run)

    assert finished(messages, "job.done") == {
        "type": "job.done",
        "jobId": JOB,
        "ok": False,
        "error": {"code": "internal", "message": "plugin exploded"},
    }


def test_an_unknown_command_answers_and_the_loop_lives_on() -> None:
    messages = drive([request(1, "job.teleport"), request(2, "models.list")], run=lambda *_: None)

    assert messages[1]["error"]["code"] == "unknown-command"
    assert messages[2]["ok"] is True


def test_a_line_that_cannot_be_answered_is_dropped() -> None:
    out = io.StringIO()
    channel = Channel(out)
    serve(io.StringIO('not json\n{"cmd": "models.list"}\n'), channel, wired(channel, nothing))
    messages = [json.loads(line) for line in out.getvalue().splitlines()]

    assert len(messages) == 1  # only the ready announcement


def test_shutdown_cancels_the_running_job_and_ends_the_conversation() -> None:
    seen: list[bool] = []

    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        seen.append(cancel.wait(5))

    messages = drive(
        [request(1, "job.run", spec=job()), request(2, "shutdown"), request(3, "models.list")],
        run=run,
    )

    assert seen == [True]
    assert {"id": 2, "ok": True} in messages
    assert all(message.get("id") != 3 for message in messages)


def test_losing_the_app_cancels_the_running_job_too() -> None:
    seen: list[bool] = []

    def run(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
        seen.append(cancel.wait(5))

    drive([request(1, "job.run", spec=job())], run=run)

    assert seen == [True]


def test_engine_build_refuses_a_model_without_an_onnx() -> None:
    out = io.StringIO()
    channel = Channel(out)
    backend = wired(channel, nothing)
    serve(
        io.StringIO(json.dumps(request(1, "engine.build", modelId="no-such-model")) + "\n"),
        channel,
        backend,
    )
    replies = [json.loads(line) for line in out.getvalue().splitlines()]

    assert replies[0]["type"] == "ready"
    assert replies[1] == {
        "id": 1,
        "ok": False,
        "error": {
            "code": "not-found",
            "message": "No ONNX for 'no-such-model' — install the model first",
        },
    }
