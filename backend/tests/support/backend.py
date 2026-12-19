"""The backend exactly as the desktop app spawns it.

`python -I -m pipeline`, UTF-8 JSONL over stdio. Nothing between the test
and the real process, the real runtime and the real GPU."""

from __future__ import annotations

import json
import subprocess
import sys
import threading
import time
import uuid
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from collections.abc import Callable
    from pathlib import Path

SHUTDOWN_GRACE_SECONDS = 15
START = "import runpy\nrunpy.run_module('pipeline', run_name='__main__')\n"


def _command(before: str) -> list[str]:
    if not before:
        return [sys.executable, "-I", "-m", "pipeline"]

    return [sys.executable, "-I", "-c", f"{before}\n{START}"]


class Backend:
    def __init__(self, before: str = "") -> None:
        """`before` is Python run inside the backend before it starts: how a test fakes what only
        that process can see, with everything else as the app spawns it."""
        self.messages: list[dict[str, Any]] = []
        self.stderr: list[str] = []
        self._next_id = 1
        self._lock = threading.Lock()
        self._changed = threading.Condition(self._lock)
        self._process = subprocess.Popen(
            _command(before),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        self._readers = [
            threading.Thread(target=self._collect, args=(stream, sink), daemon=True)
            for stream, sink in (
                (self._process.stdout, self._on_line),
                (self._process.stderr, self.stderr.append),
            )
        ]
        for reader in self._readers:
            reader.start()

    def request(self, cmd: str, **payload: Any) -> int:
        assert self._process.stdin is not None
        request_id = self._next_id
        self._next_id += 1
        self._process.stdin.write(
            json.dumps({"id": request_id, "cmd": cmd, "payload": payload}) + "\n"
        )
        self._process.stdin.flush()

        return request_id

    def wait_for(
        self, matches: Callable[[dict[str, Any]], bool], timeout: float = 120
    ) -> dict[str, Any]:
        """The first message that satisfies `matches`; fails naming what was seen instead."""
        deadline = time.monotonic() + timeout
        with self._changed:
            while True:
                found = next((message for message in self.messages if matches(message)), None)
                if found is not None:
                    return found

                remaining = deadline - time.monotonic()
                if remaining <= 0 or not self._changed.wait(remaining):
                    raise AssertionError(
                        f"no matching message within {timeout}s.\n"
                        f"stdout: {self.messages}\nstderr: {self.stderr}"
                    )

    def of_job(self, job_id: str, kind: str) -> list[dict[str, Any]]:
        with self._lock:
            return [m for m in self.messages if m.get("jobId") == job_id and m.get("type") == kind]

    def close(self) -> None:
        if self._process.poll() is None:
            try:
                self.request("shutdown")
                self._process.wait(timeout=SHUTDOWN_GRACE_SECONDS)
            except (OSError, subprocess.TimeoutExpired):
                self._process.kill()
                self._process.wait(timeout=SHUTDOWN_GRACE_SECONDS)

        self._shut()

    def kill(self) -> None:
        """What the app does when it is force-quit: the process dies without a word."""
        self._process.kill()
        self._process.wait(timeout=SHUTDOWN_GRACE_SECONDS)
        self._shut()

    def _shut(self) -> None:
        """Closes the pipes on purpose: left to the collector, they trip `filterwarnings`."""
        for reader in self._readers:
            reader.join(timeout=SHUTDOWN_GRACE_SECONDS)

        for stream in (self._process.stdin, self._process.stdout, self._process.stderr):
            if stream is not None:
                stream.close()

    def reply_to(self, request_id: int, timeout: float = 120) -> dict[str, Any]:
        return self.wait_for(lambda message: message.get("id") == request_id, timeout)

    def __enter__(self) -> Backend:
        self.wait_for(lambda message: message.get("type") == "ready", timeout=60)

        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def _on_line(self, line: str) -> None:
        try:
            message = json.loads(line)
        except json.JSONDecodeError:
            return

        with self._changed:
            self.messages.append(message)
            self._changed.notify_all()

    def _collect(self, stream: Any, sink: Callable[[str], None]) -> None:
        for line in stream:
            sink(line)


def upscale_spec(
    source: Path, out_dir: Path, job_id: str | None = None, **step: Any
) -> dict[str, Any]:
    return spec(
        source,
        out_dir,
        [{"kind": "upscale", "model": "2x-LiveActionV1", "tiling": False, **step}],
        job_id,
    )


def spec(
    source: Path,
    out_dir: Path,
    steps: list[dict[str, Any]],
    job_id: str | None = None,
    **output: Any,
) -> dict[str, Any]:
    return {
        "id": job_id or str(uuid.uuid4()),
        "inputPath": str(source),
        "output": {
            "directory": str(out_dir),
            "container": "mkv",
            "videoCodec": "auto",
            "quality": 18,
            "hardwareEncoder": True,
            **output,
        },
        "steps": steps,
        "createdAt": 1,
    }


def running_processes(*names: str) -> list[str]:
    listing = subprocess.run(
        ["tasklist", "/FO", "CSV", "/NH"], check=True, capture_output=True, text=True
    ).stdout
    lowered = listing.lower()

    return [name for name in names if f'"{name.lower()}"' in lowered]


def processes_left(*names: str, timeout: float = SHUTDOWN_GRACE_SECONDS) -> list[str]:
    """The named processes still alive once they had `timeout` seconds to exit on their own."""
    deadline = time.monotonic() + timeout

    while running_processes(*names) and time.monotonic() < deadline:
        # timing-policy: a killed child exits when Windows gets to it, and nothing streams its exit
        time.sleep(0.05)

    return running_processes(*names)
