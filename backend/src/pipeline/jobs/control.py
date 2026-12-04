"""The handle a running job is steered by: its cancel flag and its pause.

A `JobControl` is the job's cancel event — everything that waits on or checks
the cancel keeps doing so — and it also holds the job's processes when the
queue is paused. A pause asked for before the processes exist takes hold the
moment they are attached.
"""

from __future__ import annotations

import threading
from contextlib import contextmanager
from typing import TYPE_CHECKING

from ..processes.tree import ProcessTree

if TYPE_CHECKING:
    from collections.abc import Generator


class JobControl(threading.Event):
    def __init__(self) -> None:
        super().__init__()
        self._lock = threading.Lock()
        self._tree: ProcessTree | None = None
        self._paused = False

    @property
    def paused(self) -> bool:
        return self._paused

    def attach(self, tree: ProcessTree) -> None:
        """The render's processes, from now on what a pause holds."""
        with self._lock:
            self._tree = tree
            if self._paused:
                tree.suspend()

    def detach(self) -> None:
        with self._lock:
            self._tree = None

    def pause(self) -> None:
        with self._lock:
            self._paused = True
            if self._tree is not None:
                self._tree.suspend()

    def resume(self) -> None:
        with self._lock:
            self._paused = False
            if self._tree is not None:
                self._tree.resume()


@contextmanager
def held_tree(cancel: threading.Event) -> Generator[ProcessTree]:
    """A render's processes, held where a pause can reach them for as long as they live."""
    tree = ProcessTree()
    control = cancel if isinstance(cancel, JobControl) else None
    if control is not None:
        control.attach(tree)

    try:
        yield tree
    finally:
        if control is not None:
            control.detach()
        tree.close()
