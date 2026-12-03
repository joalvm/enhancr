"""One job at a time on the GPU.

`start(spec)` validates the job and answers at once; the render itself runs
on a worker thread, so the request loop stays free to cancel it, probe a file
or list models while it works. The outcome always arrives as one final
`job.done` — success, a coded failure, or a cancellation.
"""

from __future__ import annotations

import sys
import threading
import traceback
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from ..errors import BUSY, INTERNAL, BackendError
from ..protocol import Channel, Done

JobRunner = Callable[[dict[str, Any], Channel, threading.Event], None]
JobPlanner = Callable[[dict[str, Any]], dict[str, Any]]

# A cancelled render kills its processes at once, so this only bounds a
# backend that is wedged: after it, the job object takes the processes down.
SHUTDOWN_GRACE_SECONDS = 10.0


@dataclass
class ActiveJob:
    job_id: str
    cancel: threading.Event = field(default_factory=threading.Event)
    finished: threading.Event = field(default_factory=threading.Event)


class JobService:
    def __init__(self, channel: Channel, run: JobRunner, plan: JobPlanner) -> None:
        self._channel = channel
        self._run = run
        self._plan = plan
        self._lock = threading.Lock()
        self._active: ActiveJob | None = None

    def start(self, spec: dict[str, Any], reply: Callable[[Any], None]) -> None:
        """Validate, claim the GPU, answer — and only then start rendering.

        The worker thread is started after `reply` so the acceptance always
        precedes the job's own events on the wire."""
        plan = self._plan(spec)

        with self._lock:
            if self._active is not None:
                raise BackendError(BUSY, "A job is already running — it finishes first")

            active = ActiveJob(job_id=plan["jobId"])
            self._active = active

        reply({"accepted": True})
        threading.Thread(target=self._execute, args=(active, plan), daemon=True).start()

    def cancel(self, job_id: str) -> dict[str, bool]:
        """Idempotent: cancelling a job that is not running is not an error."""
        with self._lock:
            active = self._active

        if active is None or active.job_id != job_id:
            return {"cancelled": False}

        active.cancel.set()
        return {"cancelled": True}

    def shutdown(self) -> None:
        """The app is going away: stop the render and wait for its processes to die."""
        with self._lock:
            active = self._active

        if active is None:
            return

        active.cancel.set()
        active.finished.wait(SHUTDOWN_GRACE_SECONDS)

    def _execute(self, active: ActiveJob, plan: dict[str, Any]) -> None:
        error: BackendError | None = None

        try:
            self._run(plan, self._channel, active.cancel)
        except BackendError as failure:
            error = failure
        except Exception as failure:  # the seam turns anything into job.done
            traceback.print_exc(file=sys.stderr)
            error = BackendError(INTERNAL, str(failure))
        finally:
            with self._lock:
                self._active = None

            active.finished.set()

        self._channel.send(Done(active.job_id, error is None, error))
