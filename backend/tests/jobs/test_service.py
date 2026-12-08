"""One piece of work at a time on the GPU: what the service promises around a piece of work."""

from __future__ import annotations

import threading

from pipeline.jobs.service import JobService
from pipeline.protocol import Done, Event, Response
from test_app import accept, job, nothing


def test_what_waits_for_work_to_end_has_heard_how_it_ended() -> None:
    """Who waits for the work to end — the app closing — finds its last word already out, not
    still on its way: the work says it while it still holds the card."""
    entered, release, said = threading.Event(), threading.Event(), threading.Event()

    class SlowWord:
        """An outlet whose last word takes its time to go out."""

        def send(self, message: Response | Event) -> None:
            if isinstance(message, Done):
                entered.set()
                release.wait(5)
                said.set()

    service = JobService(SlowWord(), nothing, accept)
    service.start(job(), lambda _outcome: None)
    assert entered.wait(5)

    closer = threading.Thread(target=service.shutdown)
    closer.start()
    closer.join(0.3)

    assert closer.is_alive()  # it is still waiting: the last word has not gone out
    release.set()
    closer.join(5)
    assert said.is_set()
    assert not closer.is_alive()
