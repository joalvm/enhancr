"""The timeline in numbers: where the fixed cases say, and what the export takes from them.

The same cases `packages/contracts/tests/fixtures/timeline-cases.json` gives TypeScript: one
definition of the timeline, two languages, the same proof."""

from __future__ import annotations

from dataclasses import astuple
from typing import Any

import pytest

from pipeline.render.timeline import (
    Box,
    Clip,
    ClipFrame,
    Framing,
    Piece,
    Size,
    Stretch,
    at_frame,
    block_stretches,
    clip_starts,
    clips_of,
    framed,
    shown,
    timeline_frames,
    visible_rect,
)
from support.cases import fixed

MEDIA = "11111111-2222-4333-8444-555555555555"
WIDE = Size(1920, 1080)
TALL = Size(1080, 1920)
SQUARE = Size(1080, 1080)
FOUR_THREE = Size(1440, 1080)
FIT = Framing(1, 0, 0)


def clip(start: int, end: int) -> Clip:
    return Clip(media_id=MEDIA, source_start=start, source_end=end)


def sides(box: dict[str, Any]) -> tuple[Any, ...]:
    return tuple(box[side] for side in ("left", "top", "width", "height"))


@pytest.mark.parametrize("case", fixed("playhead"), ids=lambda case: case["name"])
def test_where_each_frame_of_the_timeline_lands_is_where_the_fixed_cases_say(case: dict) -> None:
    clips = [clip(c["sourceStart"], c["sourceEnd"]) for c in case["clips"]]

    assert clip_starts(clips) == case["starts"]
    assert timeline_frames(clips) == case["frames"]
    for seek in case["seeks"]:
        at = seek["at"]
        expected = ClipFrame(at["index"], at["sourceFrame"]) if at is not None else None

        assert at_frame(clips, seek["frame"]) == expected, f"frame {seek['frame']}"


@pytest.mark.parametrize("case", fixed("framing"), ids=lambda case: case["name"])
def test_where_a_clip_lands_on_the_canvas_is_where_the_fixed_cases_say(case: dict) -> None:
    canvas = Size(**case["canvas"])
    rect = framed(Framing(**case["framing"]), Size(**case["clip"]), canvas)

    assert astuple(rect) == sides(case["rect"])
    assert astuple(visible_rect(rect, canvas)) == sides(case["visible"])


@pytest.mark.parametrize(
    ("framing", "clip_size", "canvas", "piece"),
    [
        pytest.param(
            FIT,
            WIDE,
            SQUARE,
            Piece(Box(0, 0, 1920, 1080), Size(1080, 608), (0, 0), Box(0, 236, 1080, 844)),
            id="a letterboxed clip is scaled to whole pixels, its spare column cut off",
        ),
        pytest.param(
            FIT,
            TALL,
            WIDE,
            Piece(Box(0, 0, 1080, 1920), Size(608, 1080), (0, 0), Box(656, 0, 1264, 1080)),
            id="a pillarboxed clip, landing a quarter pixel in, fills whole pixels",
        ),
        pytest.param(
            Framing(2, 0, 0),
            WIDE,
            SQUARE,
            Piece(Box(480, 60, 1440, 1020), Size(1080, 1080), (0, 0), Box(0, 0, 1080, 1080)),
            id="a zoomed clip is cut before it is scaled, to what shows",
        ),
        pytest.param(
            Framing(2, 0.25, -0.5),
            WIDE,
            SQUARE,
            Piece(Box(240, 540, 1200, 1080), Size(1080, 608), (0, 0), Box(0, 0, 1080, 608)),
            id="an offset clip shows the part of itself that is still on the canvas",
        ),
        pytest.param(
            Framing(0.5, 0, 0),
            WIDE,
            WIDE,
            Piece(Box(0, 0, 1920, 1080), Size(960, 540), (0, 0), Box(480, 270, 1440, 810)),
            id="a clip smaller than the canvas is scaled down where it stands",
        ),
        pytest.param(
            Framing(2, 0.0992, 0),
            FOUR_THREE,
            SQUARE,
            Piece(Box(288, 180, 1009, 900), Size(1082, 1080), (1, 0), Box(0, 0, 1080, 1080)),
            id="what shows between two pixels of the clip is cut off after scaling",
        ),
        pytest.param(
            Framing(1, 0.013, 0),
            FOUR_THREE,
            WIDE,
            Piece(Box(0, 0, 1440, 1080), Size(1440, 1080), (0, 0), Box(265, 0, 1705, 1080)),
            id="the sliver less than half covered by the clip's own edge stays black",
        ),
        pytest.param(Framing(1, -1, 0), WIDE, WIDE, None, id="a clip off the canvas shows nothing"),
    ],
)
def test_what_is_painted_is_exactly_what_shows_of_the_clip(
    framing: Framing, clip_size: Size, canvas: Size, piece: Piece | None
) -> None:
    assert shown(framing, clip_size, canvas) == piece


def test_what_is_painted_never_leaves_the_piece_it_is_cut_out_of() -> None:
    for case in fixed("framing"):
        piece = shown(Framing(**case["framing"]), Size(**case["clip"]), Size(**case["canvas"]))
        if piece is None:
            continue

        kept_x, kept_y = piece.kept
        painted = piece.painted

        assert kept_x >= 0 and kept_y >= 0
        assert kept_x + (painted.right - painted.left) <= piece.made.width
        assert kept_y + (painted.bottom - painted.top) <= piece.made.height


@pytest.mark.parametrize(
    ("start", "end", "stretches"),
    [
        (40, 100, [Stretch(80, 16), Stretch(0, 104)]),
        (10, 20, [Stretch(20, 20)]),
        (50, 50, []),
    ],
)
def test_a_clip_takes_from_each_block_it_touches_the_frames_that_are_its_own(
    start: int, end: int, stretches: list[Stretch]
) -> None:
    assert block_stretches([0, 48, 144, 240], start, end, times=2) == stretches


def test_the_clips_of_a_project_are_read_from_its_video_track() -> None:
    project = {
        "tracks": [
            {
                "kind": "video",
                "clips": [
                    {
                        "id": MEDIA,
                        "mediaId": MEDIA,
                        "sourceStart": 100,
                        "sourceEnd": 300,
                        "framing": {"zoom": 2, "x": 0.25, "y": -0.5},
                    }
                ],
            }
        ]
    }

    assert clips_of(project) == [Clip(MEDIA, 100, 300, Framing(2, 0.25, -0.5))]
