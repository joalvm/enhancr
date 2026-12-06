"""A picture at a standard size, and the passes a model needs to take it there."""

from __future__ import annotations

import pytest

from pipeline.render.sizing import OUTPUT_SIZES, PASS_SLACK, asked, route, said, target_size

Size = tuple[int, int]


@pytest.mark.parametrize(
    ("width", "height", "short_side", "expected"),
    [
        (1920, 1080, 1440, (2560, 1440)),
        (854, 480, 1080, (1922, 1080)),
        (853, 480, 1080, (1920, 1080)),
        (1080, 1920, 1440, (1440, 2560)),
    ],
)
def test_the_picture_keeps_its_shape_with_both_sides_even(
    width: int, height: int, short_side: int, expected: Size
) -> None:
    assert target_size(width, height, short_side) == expected


def test_the_sizes_are_the_standard_ones_up_to_4k() -> None:
    assert OUTPUT_SIZES == (720, 1080, 1440, 2160)


def test_a_size_the_model_reaches_is_one_pass_and_the_fit() -> None:
    assert route(1920, 1080, 2, 2160) == [(3840, 2160)]
    assert route(1920, 1080, 2, 1440) == [(2560, 1440)]
    assert route(2560, 1440, 2, 2160) == [(3840, 2160)]


def test_a_few_pixels_short_of_a_pass_do_not_force_another() -> None:
    reaches = 1080 * 2 * PASS_SLACK
    just_within = int(reaches) - 1
    just_past = int(reaches) + 1

    assert route(1920, 1080, 2, just_within) == [target_size(1920, 1080, just_within)]
    assert len(route(1920, 1080, 2, just_past)) == 2


def test_a_size_past_one_pass_goes_through_the_size_the_next_pass_completes() -> None:
    assert route(1280, 720, 2, 2160) == [(1920, 1080), (3840, 2160)]
    assert route(854, 480, 4, 2160) == [(960, 540), (3844, 2160)]
    assert route(1080, 1920, 2, 2160) == [(2160, 3840)]
    assert route(720, 1280, 2, 2160) == [(1080, 1920), (2160, 3840)]


def test_a_model_that_enlarges_nothing_only_leaves_the_fit() -> None:
    assert route(1920, 1080, 1, 2160) == [(3840, 2160)]


def test_a_step_saved_without_a_size_never_passes_4k() -> None:
    assert asked(1920, 1080, 2, None) == []
    assert asked(1920, 1080, 2, 1440) == route(1920, 1080, 2, 1440)
    # A 4K asked to double: one pass, brought back down — never a 7680×4320 file.
    assert asked(3840, 2160, 2, None) == [(3840, 2160)]


@pytest.mark.parametrize(
    ("width", "height", "scale", "short_side"),
    [
        (1920, 1080, 2, 2160),
        (1280, 720, 2, 2160),
        (854, 480, 4, 2160),
        (2400, 1350, 2, 2160),
        (3840, 2160, 4, 720),
        (1920, 1080, 3, 1440),
        (1920, 1080, 4, 720),
    ],
)
def test_a_second_pass_is_taken_only_when_it_completes_the_size(
    width: int, height: int, scale: int, short_side: int
) -> None:
    sizes = route(width, height, scale, short_side)

    assert len(sizes) in (1, 2)

    if len(sizes) == 2:
        between, target = sizes
        assert between[0] * scale >= target[0] / PASS_SLACK
        assert between[1] * scale >= target[1] / PASS_SLACK


def test_every_stage_ends_at_or_under_the_size_asked() -> None:
    cases = [
        (1280, 720, 2, 2160),
        (854, 480, 4, 2160),
        (1920, 1080, 2, 2160),
        (1920, 1080, 2, 1440),
        (1920, 1080, 1, 2160),
    ]

    for width, height, scale, short_side in cases:
        target = target_size(width, height, short_side)

        for size in route(width, height, scale, short_side):
            assert size[0] <= target[0]
            assert size[1] <= target[1]


def test_the_route_is_said_in_one_line_for_the_job_log() -> None:
    assert said(1920, 1080, 2, route(1920, 1080, 2, 2160)) == "Upscale to 3840×2160 · ×2 once"
    assert said(1280, 720, 2, route(1280, 720, 2, 2160)) == (
        "Upscale to 3840×2160 · ×2 twice, via 1920×1080"
    )
    assert said(1920, 1080, 2, route(1920, 1080, 2, 1440)) == (
        "Upscale to 2560×1440 · ×2 once, then resized"
    )
    # A 854×480 picture at 2160 is 3844 wide: the shape is kept, not rounded to a familiar size.
    assert said(854, 480, 4, route(854, 480, 4, 2160)) == (
        "Upscale to 3844×2160 · ×4 twice, via 960×540, then resized"
    )
