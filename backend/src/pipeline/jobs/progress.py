"""Reduces the render's stderr to what a person watches.

VSPipe reports with carriage returns on one line, announces the clip as one
JSON line, and tallies its frames at the end. This turns that stream into
logs, progress and facts — pure, so the reader threads only feed it.
"""

from __future__ import annotations

import json
import re
import threading
from dataclasses import dataclass

PROGRESS_INTERVAL = 0.25  # seconds between progress events; more would only cost IPC

_FRAME = re.compile(r"^Frame:\s*(\d+)\s*/\s*(\d+)")
_OUTPUT = re.compile(r"^Output\s+(\d+)\s+frames?\s+in\b")


@dataclass(frozen=True)
class Info:
    """What the clip promised before the first frame: the contract the render is checked against."""

    frames: int
    width: int
    height: int
    fps_num: int
    fps_den: int
    format: str
    matrix: str
    transfer: int | None
    primaries: int | None
    range: int | None


@dataclass(frozen=True)
class Measured:
    frame: int
    total: int
    fps: float | None
    eta_seconds: float | None


@dataclass(frozen=True)
class Line:
    text: str


@dataclass(frozen=True)
class Finished:
    frames: int  # VSPipe's own tally of the frames it wrote


Outcome = Info | Measured | Line | Finished


class ProgressTracker:
    """Feed it stderr as it arrives; it answers with what deserves to cross the boundary."""

    def __init__(self, interval: float = PROGRESS_INTERVAL) -> None:
        self._interval = interval
        self._lock = threading.Lock()
        self._pending = ""
        self._last_sent = float("-inf")
        self._origin: tuple[float, int] | None = None
        self._total = 0

    def feed(self, chunk: str, now: float) -> list[Outcome]:
        with self._lock:
            self._pending += chunk
            # A carriage return ends a progress update just like a newline does.
            *lines, self._pending = re.split(r"[\r\n]", self._pending)
            return [
                outcome for line in lines if (outcome := self._read(line.strip(), now)) is not None
            ]

    def _read(self, line: str, now: float) -> Outcome | None:
        if line == "":
            return None

        if line.startswith("enhancr:"):
            return self._info(line[len("enhancr:") :])

        frame = _FRAME.match(line)
        if frame:
            return self._measure(int(frame.group(1)), now)

        tally = _OUTPUT.match(line)
        if tally:
            return Finished(int(tally.group(1)))

        return Line(line)

    def _info(self, body: str) -> Outcome:
        try:
            facts = json.loads(body)
            info = Info(
                frames=int(facts["frames"]),
                width=int(facts["width"]),
                height=int(facts["height"]),
                fps_num=int(facts["fpsNum"]),
                fps_den=int(facts["fpsDen"]),
                format=str(facts["format"]),
                matrix=str(facts.get("matrix") or "709"),
                transfer=facts.get("transfer"),
                primaries=facts.get("primaries"),
                range=facts.get("range"),
            )
        except (json.JSONDecodeError, KeyError, TypeError, ValueError):
            return Line(f"enhancr:{body}")

        self._total = info.frames

        return info

    def _measure(self, frame: int, now: float) -> Outcome | None:
        if self._origin is None:
            self._origin = (now, frame)

        started, first = self._origin
        fps = (frame - first) / (now - started) if now > started and frame > first else None
        total = self._total

        if total <= 0:
            return None  # nothing to measure against until the clip announces itself

        if frame < total and now - self._last_sent < self._interval:
            return None  # the last frame always gets through; the rest are spaced out

        self._last_sent = now

        return Measured(
            frame=frame,
            total=total,
            fps=fps,
            eta_seconds=(total - frame) / fps if fps else None,
        )
