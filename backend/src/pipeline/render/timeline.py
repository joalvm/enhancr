"""The timeline in numbers, pure: the mirror of the contracts' `playhead.ts` and `framing.ts`.

The stage is drawn from the TypeScript and the export is written from here, so both are held to
the same fixed cases. What only the export needs lives here too: the stretch of each block's
master that a clip is read from, and the piece of a clip that has to be scaled to paint what
shows of it on the canvas.
"""

from __future__ import annotations

from dataclasses import dataclass
from math import ceil, floor
from typing import TYPE_CHECKING, Any

from .blocks import blocks_between

if TYPE_CHECKING:
    from collections.abc import Sequence


@dataclass(frozen=True, slots=True)
class Size:
    width: int
    height: int


@dataclass(frozen=True, slots=True)
class Rect:
    """A stretch of the canvas in its pixels; not whole ones, where a clip lands between two."""

    left: float
    top: float
    width: float
    height: float


@dataclass(frozen=True, slots=True)
class Box:
    """A stretch of whole pixels of the canvas, or of a clip: `[left, right) × [top, bottom)`."""

    left: int
    top: int
    right: int
    bottom: int


@dataclass(frozen=True, slots=True)
class Framing:
    """How a clip sits on the canvas: 1 fits it inside; larger crops it. `x` and `y` move its
    centre from the canvas centre by a share of the canvas."""

    zoom: float = 1
    x: float = 0
    y: float = 0


@dataclass(frozen=True, slots=True)
class Clip:
    """A stretch of a medium on the track, `[source_start, source_end)`, as its framing shows it."""

    media_id: str
    source_start: int
    source_end: int
    framing: Framing = Framing()


@dataclass(frozen=True, slots=True)
class ClipFrame:
    """Where a timeline frame lands: the clip it falls on and the frame of its source it shows."""

    index: int
    source_frame: int


@dataclass(frozen=True, slots=True)
class Stretch:
    """A run of frames of a file: `[first, first + count)`."""

    first: int
    count: int


@dataclass(frozen=True, slots=True)
class Piece:
    """What is taken of a clip to paint what shows of it on the canvas.

    `cut` is the stretch of the clip's own pixels that covers what shows — whole ones, never one
    fewer. `made` is its size once scaled, its edges on whole pixels of the canvas. From it, the
    part that starts at `kept` and is as big as `painted` is set down with its corner at
    `painted`'s: those canvas pixels change, and no others. A sliver of the canvas less than half
    covered by the clip's own edge stays as it was."""

    cut: Box
    made: Size
    kept: tuple[int, int]
    painted: Box


def clips_of(project: dict[str, Any]) -> list[Clip]:
    """The clips of the project's video track, as the timeline reads them."""
    return [_clip(raw) for raw in project["tracks"][0]["clips"]]


def clip_starts(clips: Sequence[Clip]) -> list[int]:
    """The timeline frame each clip starts on: the track is magnetic, so no clip leaves a gap."""
    starts = []
    at = 0

    for clip in clips:
        starts.append(at)
        at += clip.source_end - clip.source_start

    return starts


def timeline_frames(clips: Sequence[Clip]) -> int:
    """How many frames the timeline holds: the frames of its clips counted together."""
    return sum(clip.source_end - clip.source_start for clip in clips)


def at_frame(clips: Sequence[Clip], frame: int) -> ClipFrame | None:
    """The clip a timeline frame falls on and the frame of its source it shows; None off the
    timeline."""
    if frame < 0:
        return None

    at = frame

    for index, clip in enumerate(clips):
        length = clip.source_end - clip.source_start

        if at < length:
            return ClipFrame(index, clip.source_start + at)

        at -= length

    return None


def block_stretches(bounds: Sequence[int], start: int, end: int, times: int) -> list[Stretch]:
    """What a clip `[start, end)` of a medium takes from the masters of its blocks, in order.

    Each block gives the frames of its master that are the clip's own: `times` for each frame of
    the medium, since the chain may make more than one of a frame."""
    return [
        Stretch(
            first=(max(bounds[index], start) - bounds[index]) * times,
            count=(min(bounds[index + 1], end) - max(bounds[index], start)) * times,
        )
        for index in blocks_between(bounds, start, end)
    ]


def framed(framing: Framing, clip: Size, canvas: Size) -> Rect:
    """Where a clip lands on the canvas, in its pixels: fitted inside it, zoomed about its centre
    and moved from there by a share of the canvas."""
    fit = min(canvas.width / clip.width, canvas.height / clip.height)
    width = clip.width * fit * framing.zoom
    height = clip.height * fit * framing.zoom

    return Rect(
        left=(canvas.width - width) / 2 + framing.x * canvas.width,
        top=(canvas.height - height) / 2 + framing.y * canvas.height,
        width=width,
        height=height,
    )


def visible_rect(rect: Rect, canvas: Size) -> Rect:
    """The whole canvas pixels the clip paints: a pixel counts as soon as the clip touches it."""
    left = max(0, floor(rect.left))
    top = max(0, floor(rect.top))
    right = min(canvas.width, ceil(rect.left + rect.width))
    bottom = min(canvas.height, ceil(rect.top + rect.height))

    return Rect(left, top, max(0, right - left), max(0, bottom - top))


def shown(framing: Framing, clip: Size, canvas: Size) -> Piece | None:
    """How a clip is painted so that what shows of it is what the canvas gets, and nothing else.

    Only what shows is scaled, and it is scaled to whole pixels of the canvas: the pixel or two
    its edges fall between are cut off afterwards, not smeared into the picture."""
    rect = framed(framing, clip, canvas)
    shows = _whole_box(visible_rect(rect, canvas))

    if shows.right <= shows.left or shows.bottom <= shows.top:
        return None

    x0, x1, left, width = _axis(
        rect.left, rect.width / clip.width, (shows.left, shows.right), clip.width
    )
    y0, y1, top, height = _axis(
        rect.top, rect.height / clip.height, (shows.top, shows.bottom), clip.height
    )
    painted = _overlap(shows, Box(left, top, left + width, top + height))

    if painted.right <= painted.left or painted.bottom <= painted.top:
        return None

    return Piece(
        Box(x0, y0, x1, y1), Size(width, height), (painted.left - left, painted.top - top), painted
    )


def _clip(raw: dict[str, Any]) -> Clip:
    framing = raw["framing"]

    return Clip(
        media_id=raw["mediaId"],
        source_start=raw["sourceStart"],
        source_end=raw["sourceEnd"],
        framing=Framing(framing["zoom"], framing["x"], framing["y"]),
    )


def _whole_box(rect: Rect) -> Box:
    return Box(
        int(rect.left), int(rect.top), int(rect.left + rect.width), int(rect.top + rect.height)
    )


def _axis(
    origin: float, scale: float, shows: tuple[int, int], limit: int
) -> tuple[int, int, int, int]:
    """One axis of the piece.

    `origin` is where the clip starts on the canvas and `scale` the canvas pixels in a pixel of
    it; `shows` is what shows, out of the `limit` pixels of the clip. Said back: the first and
    the last of its pixels that cover what shows, and where that stretch lands once it is scaled
    to whole pixels — and how long it comes."""
    first = max(0, floor((shows[0] - origin) / scale))
    last = min(limit, ceil((shows[1] - origin) / scale))
    start = _whole(origin + first * scale)

    return first, last, start, _whole(origin + last * scale) - start


def _overlap(one: Box, other: Box) -> Box:
    """The canvas pixels two stretches both cover."""
    return Box(
        max(one.left, other.left),
        max(one.top, other.top),
        min(one.right, other.right),
        min(one.bottom, other.bottom),
    )


def _whole(place: float) -> int:
    """The nearest canvas pixel; a half goes up."""
    return floor(place + 0.5)
