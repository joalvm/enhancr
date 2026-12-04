"""Line codec for the stdio JSONL protocol with the Electron main process.

Mirrors packages/contracts/src/backend-protocol.ts — the TS schemas are
authoritative; these dataclasses only shape what the backend writes. Encoding
is pure so every message can be checked line by line; `Channel` adds just the
lock that keeps the request loop and a worker thread from interleaving on
stdout.
"""

from __future__ import annotations

import io
import json
import sys
import threading
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, TextIO

if TYPE_CHECKING:
    from pathlib import Path

    from .errors import BackendError

PROTOCOL_VERSION = 1


@dataclass(frozen=True)
class Request:
    id: int
    cmd: str
    payload: dict[str, Any]


@dataclass(frozen=True)
class Response:
    id: int
    ok: bool
    result: Any = None
    error: BackendError | None = None


@dataclass(frozen=True)
class Ready:
    protocol: int


@dataclass(frozen=True)
class Stage:
    job_id: str
    stage: str
    label: str


@dataclass(frozen=True)
class Progress:
    job_id: str
    frame: int
    total_frames: int
    fps: float | None
    eta_seconds: float | None


@dataclass(frozen=True)
class Log:
    job_id: str
    line: str


@dataclass(frozen=True)
class Done:
    job_id: str
    ok: bool
    error: BackendError | None = None
    output: Path | None = None


@dataclass(frozen=True)
class EngineProgress:
    build_id: str
    phase: str


Event = Ready | Stage | Progress | Log | Done | EngineProgress


def parse_request(line: str) -> Request | None:
    """None for anything that cannot be answered: not a JSON object, or no integer id."""
    try:
        raw = json.loads(line)
        payload = raw.get("payload")
        return Request(
            id=int(raw["id"]),
            cmd=str(raw["cmd"]),
            payload=payload if isinstance(payload, dict) else {},
        )
    except (json.JSONDecodeError, KeyError, TypeError, ValueError, AttributeError):
        return None


def encode(message: Response | Event) -> str:
    if isinstance(message, Response):
        body: dict[str, Any] = {"id": message.id, "ok": message.ok}
        if message.result is not None:
            body["result"] = message.result
        if message.error is not None:
            body["error"] = message.error.as_json()
    else:
        body = _event(message)
    # ensure_ascii keeps stdout valid whatever the console's code page is.
    return json.dumps(body, separators=(",", ":"))


def _event(message: Event) -> dict[str, Any]:
    if isinstance(message, Ready):
        return {"type": "ready", "protocol": message.protocol}
    if isinstance(message, Stage):
        return {
            "type": "job.stage",
            "jobId": message.job_id,
            "stage": message.stage,
            "label": message.label,
        }
    if isinstance(message, Progress):
        return {
            "type": "job.progress",
            "jobId": message.job_id,
            "frame": message.frame,
            "totalFrames": message.total_frames,
            "fps": message.fps,
            "etaSeconds": message.eta_seconds,
        }
    if isinstance(message, Log):
        return {"type": "job.log", "jobId": message.job_id, "line": message.line}
    if isinstance(message, Done):
        body: dict[str, Any] = {"type": "job.done", "jobId": message.job_id, "ok": message.ok}
        if message.error is not None:
            body["error"] = message.error.as_json()
        if message.output is not None and message.output.exists():
            body["output"] = {"path": str(message.output), "bytes": message.output.stat().st_size}
        return body
    return {"type": "engine.progress", "buildId": message.build_id, "phase": message.phase}


class Channel:
    """Whole-line writes to the backend's stdout, serialised across threads."""

    def __init__(self, stream: TextIO) -> None:
        self._stream = stream
        self._lock = threading.Lock()

    def send(self, message: Response | Event) -> None:
        line = encode(message) + "\n"
        with self._lock:
            try:
                self._stream.write(line)
                self._stream.flush()
            except OSError:
                # The reader is gone (the app quit): there is nobody left to tell.
                pass


def stdio_channel() -> Channel:
    """Stdout as UTF-8 regardless of the console's code page."""
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    return Channel(sys.stdout)
