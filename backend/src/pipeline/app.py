"""The JSONL request loop — the backend's only entry after `__main__`.

One thread reads requests and answers them in order. Work on the GPU or an engine build
never blocks that thread: `job.run`, `blocks.process` and `export.run` are accepted and reported
through events, `engine.build` answers from its own thread once the engine exists. Anything
unknown or malformed answers with a coded error instead of killing the loop,
because a dead backend means a dead queue.
"""

from __future__ import annotations

import threading
from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING, Any, TextIO

from . import errors
from .engines.service import BuildReport, build
from .errors import BackendError
from .models.catalog import list_models, model_file
from .protocol import PROTOCOL_VERSION, Channel, Ready, Response, parse_request
from .system.info import system_info
from .system.probe import probe_video

if TYPE_CHECKING:
    from .jobs.service import JobService

Reply = Callable[[Any], None]
Handler = Callable[[dict[str, Any], Reply], None]


def serve(stdin: TextIO, channel: Channel, backend: Backend) -> int:
    """Read requests until `shutdown` or EOF; returns the process exit code."""
    channel.send(Ready(PROTOCOL_VERSION))

    for raw in stdin:
        request = parse_request(raw)
        if request is None:
            continue

        reply = _reply_once(channel, request.id)
        if request.cmd == "shutdown":
            reply(None)
            break

        _dispatch(backend, request.cmd, request.payload, reply)

    backend.close()
    return 0


def _dispatch(backend: Backend, cmd: str, payload: dict[str, Any], reply: Reply) -> None:
    handler = backend.handler(cmd)
    if handler is None:
        reply(BackendError(errors.UNKNOWN_COMMAND, f"Unknown command: {cmd}"))
        return

    try:
        handler(payload, reply)
    except BackendError as error:
        reply(error)
    except Exception as error:  # one failed command must not kill the loop
        reply(BackendError(errors.INTERNAL, str(error)))


def _reply_once(channel: Channel, request_id: int) -> Reply:
    """Answers a request the first time only — a handler cannot answer twice."""
    answered = False

    def reply(outcome: Any) -> None:
        nonlocal answered
        if answered:
            return

        answered = True
        if isinstance(outcome, BackendError):
            channel.send(Response(request_id, False, error=outcome))
        else:
            channel.send(Response(request_id, True, result=outcome))

    return reply


class Backend:
    """Owns what outlives a request: the work on the GPU and the engine builds."""

    def __init__(  # noqa: PLR0913, PLR0917 — what the backend owns, each of a kind of its own
        self,
        channel: Channel,
        jobs: JobService,
        blocks: JobService,
        exports: JobService,
        build_engine: Build = build,
    ) -> None:
        self.jobs = jobs
        self.blocks = blocks
        self.exports = exports
        self._channel = channel
        self._build = build_engine

    def handler(self, cmd: str) -> Handler | None:
        return self._handlers().get(cmd)

    def close(self) -> None:
        self.jobs.shutdown()
        self.blocks.shutdown()
        self.exports.shutdown()

    def _handlers(self) -> dict[str, Handler]:
        return {
            "system.info": lambda payload, reply: reply(system_info()),
            "models.list": lambda payload, reply: reply(list_models()),
            "media.probe": lambda payload, reply: reply(probe_video(payload["path"])),
            "job.run": self._job_run,
            "job.cancel": lambda payload, reply: reply(self.jobs.cancel(payload["jobId"])),
            "job.pause": lambda payload, reply: reply(self.jobs.pause(payload["jobId"])),
            "job.resume": lambda payload, reply: reply(self.jobs.resume(payload["jobId"])),
            "blocks.process": self._block_process,
            "export.run": self._export_run,
            "export.cancel": lambda payload, reply: reply(self.exports.cancel(payload["exportId"])),
            "engine.build": self._engine_build,
        }

    def _job_run(self, payload: dict[str, Any], reply: Reply) -> None:
        self.jobs.start(payload["spec"], reply)

    def _block_process(self, payload: dict[str, Any], reply: Reply) -> None:
        self.blocks.start(payload["block"], reply)

    def _export_run(self, payload: dict[str, Any], reply: Reply) -> None:
        self.exports.start(payload["export"], reply)

    def _engine_build(self, payload: dict[str, Any], reply: Reply) -> None:
        model_id = str(payload["modelId"])
        onnx = Path(payload["onnx"]) if payload.get("onnx") else model_file(model_id)
        build_id = str(payload.get("buildId") or model_id)

        if not onnx.exists():
            reply(
                BackendError(
                    errors.NOT_FOUND, f"No ONNX for '{model_id}' — install the model first"
                )
            )
            return

        threading.Thread(
            target=self._build,
            args=(onnx, model_id, build_id, self._channel, reply),
            daemon=True,
        ).start()


Build = Callable[[Path, str, str, Channel, BuildReport], None]
