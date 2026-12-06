"""How many streams a model gets on a card — from what a stream costs and what the card has.

A stream is one frame in flight through a model. What it costs was measured running, on an RTX
3060 Ti the 2026-12-04 and the 2026-12-05: so many MB per megapixel the model is shown, for each
stream. What the card has, the card says; what is left past the headroom is what the streams
share. Pure.
"""

from __future__ import annotations

# MB a stream takes per megapixel the model is shown, by what the model does. Measured running —
# ten times what the engine builder reports.
MB_PER_MEGAPIXEL = {"upscale": 1536, "denoise": 1365, "interpolate": 634}

# What is left to everything else that holds the card: the app, VSPipe, the encoder, the model.
HEADROOM_MB = 2048


def fit_streams(
    requested: int, shown: tuple[int, int], cost: int, memory_mb: int | None
) -> tuple[int, int]:
    """The streams a model gets on a frame of `shown` width and height, and the MB each takes.

    Never more than were asked, and never fewer than one: a model that does not fit even alone
    still runs, the way it ran before anyone counted. A card that does not say its memory is not
    argued with: everything asked is given."""
    each = round(shown[0] * shown[1] * cost / 1_000_000)

    if memory_mb is None:
        return requested, each

    return max(1, min(requested, max(0, memory_mb - HEADROOM_MB) // (each or 1))), each


def streams_line(streams: int, asked: int, each: int, memory_mb: int) -> str:
    """The cut in one line, for the job log."""
    return (
        f"Streams: {streams} of {asked} — about {_gb(each)} GB each, "
        f"{_gb(memory_mb - HEADROOM_MB)} GB to share"
    )


def _gb(mb: int) -> str:
    return f"{mb / 1024:.1f}"
