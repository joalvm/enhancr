"""The one failure a render's log can name by itself: the GPU ran out of memory."""

from __future__ import annotations

# What VSPipe and the engines under it print once the card has no memory left, in lower case.
MARKS = ("out of memory", "outofmemory", "cudaerrormemoryallocation", "cuda_error_out_of_memory")


class MemoryWatch:
    """Fed a render's stderr line by line; remembers whether any line said memory ran out."""

    __slots__ = ("exhausted",)

    def __init__(self) -> None:
        self.exhausted = False

    def feed(self, line: str) -> None:
        lowered = line.lower()
        if any(mark in lowered for mark in MARKS):
            self.exhausted = True
