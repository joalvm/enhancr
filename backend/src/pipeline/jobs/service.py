"""One piece of work at a time on the GPU.

`start(spec)` validates the work and answers at once; the render itself runs on a worker
thread, so the request loop stays free to cancel it, probe a file or list models while it
works. The outcome always arrives as one final event — success, a coded failure, or a
cancellation.

The card is claimed through `GpuClaim`: a job of the queue and a block of a project come
through two services, and still never hold it together.
"""

from __future__ import annotations

import sys
import threading
import traceback
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ..errors import BUSY, INTERNAL, BackendError
from ..protocol import Done, Outlet
from .control import JobControl

JobRunner = Callable[[dict[str, Any], Outlet, threading.Event], Path | None]
JobPlanner = Callable[[dict[str, Any]], dict[str, Any]]

# A cancelled render kills its processes at once, so this only bounds a
# backend that is wedged: after it, the job object takes the processes down.
SHUTDOWN_GRACE_SECONDS = 10.0


@dataclass
class ActiveJob:
    job_id: str
    cancel: JobControl = field(default_factory=JobControl)
    finished: threading.Event = field(default_factory=threading.Event)


class GpuClaim:
    """The card, held by one piece of work at a time — whichever service brought it."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._active: ActiveJob | None = None

    def take(self, job_id: str) -> ActiveJob | None:
        """The card for the work called `job_id`; None while another piece of work holds it."""
        with self._lock:
            if self._active is not None:
                return None

            self._active = ActiveJob(job_id=job_id)

            return self._active

    def held_by(self) -> ActiveJob | None:
        with self._lock:
            return self._active

    def release(self) -> None:
        with self._lock:
            self._active = None


class JobService:
    def __init__(
        self,
        channel: Outlet,
        run: JobRunner,
        plan: JobPlanner,
        claim: GpuClaim | None = None,
    ) -> None:
        self._channel = channel
        self._run = run
        self._plan = plan
        self._claim = claim if claim is not None else GpuClaim()

    def start(self, spec: dict[str, Any], reply: Callable[[Any], None]) -> None:
        """Validate, claim the GPU, answer — and only then start rendering.

        The worker thread is started after `reply` so the acceptance always
        precedes the job's own events on the wire."""
        plan = self._plan(spec)
        active = self._claim.take(plan["jobId"])

        if active is None:
            raise BackendError(BUSY, "The GPU is busy with other work — it finishes first")

        reply({"accepted": True})
        threading.Thread(target=self._execute, args=(active, plan), daemon=True).start()

    def cancel(self, job_id: str) -> dict[str, bool]:
        """Idempotent: cancelling a job that is not running is not an error."""
        active = self._running(job_id)

        if active is None:
            return {"cancelled": False}

        active.cancel.set()
        return {"cancelled": True}

    def pause(self, job_id: str) -> dict[str, bool]:
        """Holds the running job where it stands. Idempotent, like cancel."""
        active = self._running(job_id)
        if active is None:
            return {"paused": False}

        active.cancel.pause()
        return {"paused": True}

    def resume(self, job_id: str) -> dict[str, bool]:
        active = self._running(job_id)
        if active is None:
            return {"resumed": False}

        active.cancel.resume()
        return {"resumed": True}

    def _running(self, job_id: str) -> ActiveJob | None:
        active = self._claim.held_by()

        return active if active is not None and active.job_id == job_id else None

    def shutdown(self) -> None:
        """The app is going away: stop the render and wait for its processes to die."""
        active = self._claim.held_by()

        if active is None:
            return

        active.cancel.set()
        active.cancel.resume()  # a frozen process cannot hear that it is being stopped
        active.finished.wait(SHUTDOWN_GRACE_SECONDS)

    def _execute(self, active: ActiveJob, plan: dict[str, Any]) -> None:
        error: BackendError | None = None
        output: Path | None = None

        try:
            try:
                output = self._run(plan, self._channel, active.cancel)
            except BackendError as failure:
                error = failure
            except Exception as failure:  # the seam turns anything into the work's own last event
                traceback.print_exc(file=sys.stderr)
                error = BackendError(INTERNAL, str(failure))

            # Said while the work still holds the card, so that it really is its last word:
            # nothing that starts after it gets to speak first, and whoever waits for the work
            # to end has heard it.
            self._channel.send(
                Done(active.job_id, error is None, error, output if error is None else None)
            )
        finally:
            self._claim.release()
            active.finished.set()
