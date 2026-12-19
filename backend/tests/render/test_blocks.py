"""How a medium is cut into blocks: where the fixed cases say, and what each takes besides."""

from __future__ import annotations

from typing import Any

import pytest

from pipeline.render.blocks import BLOCK_SECONDS, HANDLE_FRAMES, blocks_between, layout, range_of
from support.cases import fixed


def test_blocks_grow_from_two_seconds_to_thirty_with_two_frames_around_each() -> None:
    assert BLOCK_SECONDS == (2, 4, 8, 16, 30)
    assert HANDLE_FRAMES == 2


@pytest.mark.parametrize("case", fixed("blocks"), ids=lambda case: case["name"])
def test_a_medium_is_parted_where_the_fixed_cases_say(case: dict[str, Any]) -> None:
    assert layout(case["frames"], case["fpsNum"], case["fpsDen"]) == case["bounds"]


@pytest.mark.parametrize("case", fixed("blocks"), ids=lambda case: case["name"])
def test_the_blocks_a_stretch_touches_are_which_the_fixed_cases_say(case: dict[str, Any]) -> None:
    for stretch in case["ranges"]:
        told = f"[{stretch['start']}, {stretch['end']}) of {case['bounds']}"

        assert (
            blocks_between(case["bounds"], stretch["start"], stretch["end"]) == stretch["blocks"]
        ), told


@pytest.mark.parametrize(
    ("index", "taken"),
    [
        (0, (0, 48, 0, 2)),  # nothing comes before the medium's first frame
        (1, (48, 144, 2, 2)),
        (2, (144, 240, 2, 0)),  # nor after its last
    ],
)
def test_a_block_takes_two_frames_on_each_side_as_far_as_the_medium_has_them(
    index: int, taken: tuple[int, int, int, int]
) -> None:
    block = range_of([0, 48, 144, 240], index)

    assert (block.start, block.end, block.before, block.after) == taken


def test_a_medium_too_short_for_context_has_blocks_of_their_own_frames_alone() -> None:
    block = range_of(layout(3, 24, 1), 0)

    assert (block.start, block.end, block.before, block.after) == (0, 3, 0, 0)
