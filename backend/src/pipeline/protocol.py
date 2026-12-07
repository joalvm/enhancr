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
from typing import TYPE_CHECKING, Any, Protocol, TextIO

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


@dataclass(frozen=True)
class BlockProgress:
    """How far a block is — a job's progress, told about a block."""

    block_id: str
    frame: int
    total_frames: int
    fps: float | None
    eta_seconds: float | None


@dataclass(frozen=True)
class BlockDone:
    """A block that ended: well, or saying why it did not."""

    block_id: str
    ok: bool
    error: BackendError | None = None


Event = Ready | Stage | Progress | Log | Done | EngineProgress | BlockProgress | BlockDone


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
    """The body of an event. Every kind has its case: one more kind, and this no longer compiles."""
    body: dict[str, Any]

    match message:
        case Ready():
            body = {"type": "ready", "protocol": message.protocol}
        case Stage():
            body = {
                "type": "job.stage",
                "jobId": message.job_id,
                "stage": message.stage,
                "label": message.label,
            }
        case Progress():
            body = {"type": "job.progress", "jobId": message.job_id, **_measured(message)}
        case Log():
            body = {"type": "job.log", "jobId": message.job_id, "line": message.line}
        case Done():
            body = _job_done(message)
        case BlockProgress():
            # Never `id`: main reads any line that has one as the answer to a request.
            body = {"type": "block.progress", "blockId": message.block_id, **_measured(message)}
        case BlockDone():
            body = _block_done(message)
        case EngineProgress():
            body = {"type": "engine.progress", "buildId": message.build_id, "phase": message.phase}

    return body


def _measured(told: Progress | BlockProgress) -> dict[str, Any]:
    """How far something is, in numbers — a job's or a block's; each names itself beside them."""
    return {
        "frame": told.frame,
        "totalFrames": told.total_frames,
        "fps": told.fps,
        "etaSeconds": told.eta_seconds,
    }


def _job_done(message: Done) -> dict[str, Any]:
    body: dict[str, Any] = {"type": "job.done", "jobId": message.job_id, "ok": message.ok}
    output = message.output

    if message.error is not None:
        body["error"] = message.error.as_json()

    if output is not None and output.exists():
        body["output"] = {"path": str(output), "bytes": output.stat().st_size}

    return body


def _block_done(message: BlockDone) -> dict[str, Any]:
    body: dict[str, Any] = {"type": "block.done", "blockId": message.block_id, "ok": message.ok}

    if message.error is not None:
        body["error"] = message.error.as_json()

    return body


class Outlet(Protocol):
    """What the backend says something through: the channel to the app, or one that retells it
    in its own words, as the one a block's render is given does."""

    def send(self, message: Response | Event) -> None: ...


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
