"""Line codec for the stdio JSONL protocol with the Electron main process.

Contracts mirrored from packages/contracts/src/backend-protocol.ts — the TS
side is authoritative; these dataclasses only shape what the backend emits
and consumes. Anything unknown on stdout is dropped, never crashes.
"""

from __future__ import annotations

import json
import sys
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class Request:
    id: int
    cmd: str
    payload: dict[str, Any] = field(default_factory=dict)


@dataclass
class Response:
    id: int
    ok: bool
    result: Any = None
    error: str | None = None


@dataclass
class ProgressEvent:
    job_id: str
    frame: int
    total_frames: int
    fps: float | None
    eta_seconds: float | None = None


@dataclass
class LogEvent:
    job_id: str
    line: str


@dataclass
class DoneEvent:
    job_id: str
    ok: bool
    error: str | None = None


def parse_request(line: str) -> Request | None:
    try:
        raw = json.loads(line)
        return Request(
            id=int(raw["id"]),
            cmd=str(raw["cmd"]),
            payload=raw.get("payload") or {},
        )
    except (json.JSONDecodeError, KeyError, TypeError, ValueError):
        return None


def emit(message: Response | ProgressEvent | LogEvent | DoneEvent) -> None:
    if isinstance(message, Response):
        body: dict[str, Any] = {"id": message.id, "ok": message.ok}
        if message.result is not None:
            body["result"] = message.result
        if message.error is not None:
            body["error"] = message.error
    else:
        body = _event_body(message)
    sys.stdout.write(json.dumps(body, separators=(",", ":")) + "\n")
    sys.stdout.flush()


def _event_body(message: ProgressEvent | LogEvent | DoneEvent) -> dict[str, Any]:
    data = asdict(message)
    data["jobId"] = data.pop("job_id")
    if message.__class__.__name__ == "ProgressEvent":
        data["frame"] = data.pop("frame")
        data["totalFrames"] = data.pop("total_frames")
        data["etaSeconds"] = data.pop("eta_seconds")
        return {"type": "job.progress", **data}
    if message.__class__.__name__ == "LogEvent":
        return {"type": "job.log", **data}
    body = {"type": "job.done", **data}
    if body.get("error") is None:
        body.pop("error")
    return body
