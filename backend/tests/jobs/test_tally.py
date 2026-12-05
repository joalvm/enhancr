"""The progress of the whole job, from what each of its legs reports."""

from __future__ import annotations

import pytest

from pipeline.jobs.tally import Standing, Tally


def test_one_leg_counts_its_own_frames_and_estimates_from_its_own_speed() -> None:
    tally = Tally([1])
    tally.opened(0, 48)

    assert tally.standing(12, fps=10.0) == Standing(frame=12, total=48, fps=10.0, eta_seconds=3.6)
    assert tally.standing(48, fps=10.0) == Standing(frame=48, total=48, fps=10.0, eta_seconds=0.0)


def test_one_leg_that_interpolates_still_counts_its_own_frames() -> None:
    tally = Tally([2])
    tally.opened(0, 96)

    assert tally.standing(24, fps=None) == Standing(frame=24, total=96, fps=None, eta_seconds=None)
    assert tally.standing(96, fps=12.0).frame == 96


def test_each_leg_weighs_as_the_frames_it_writes_and_the_count_never_steps_back() -> None:
    # An upscale that writes 48 frames and then an interpolation that writes 96: 144 frames of
    # work, told in the 96 frames of the file that comes out.
    tally = Tally([1, 2])
    tally.opened(0, 48)

    assert tally.standing(24, fps=None).frame == 16
    assert tally.standing(48, fps=None).frame == 32

    tally.opened(1, 96)

    assert tally.standing(0, fps=None).frame == 32
    assert tally.standing(48, fps=None).frame == 64
    assert tally.standing(96, fps=None).frame == 96


def test_the_end_of_a_leg_that_is_not_the_last_is_not_the_end_of_the_job() -> None:
    # Three models in a row, the last of them interpolating: a quarter of the work each for the
    # first two, half for the last.
    tally = Tally([1, 1, 2])
    tally.opened(0, 48)

    # A quarter told, and three quarters of the work still to come at the speed measured.
    assert tally.standing(48, fps=10.0) == Standing(frame=24, total=96, fps=10.0, eta_seconds=14.4)

    tally.opened(1, 48)

    assert tally.standing(48, fps=10.0) == Standing(frame=48, total=96, fps=10.0, eta_seconds=9.6)

    tally.opened(2, 96)

    assert tally.standing(96, fps=10.0) == Standing(frame=96, total=96, fps=10.0, eta_seconds=0.0)


def test_legs_that_interpolate_in_turn_multiply_each_other() -> None:
    # A leg that interpolates ×2 and one that then interpolates ×4: the second writes 8 frames for
    # each frame of the video, and the file that comes out has 8 per frame of the video.
    tally = Tally([2, 4])
    tally.opened(0, 24)

    assert tally.standing(0, fps=None).total == 96

    tally.opened(1, 96)

    # 24 of the 120 frames of work are done: 19 of the 96 that come out.
    assert tally.standing(0, fps=None).frame == 19
    assert tally.standing(96, fps=None).frame == 96


@pytest.mark.parametrize(("frames", "fps", "expected"), [(0, 10.0, 14.4), (24, 10.0, 12.0)])
def test_the_estimate_covers_the_legs_still_to_come(
    frames: int, fps: float, expected: float
) -> None:
    # Ten frames a second in a leg of 48, with 96 more to write in the next one.
    tally = Tally([1, 2])
    tally.opened(0, 48)

    assert tally.standing(frames, fps=fps).eta_seconds == pytest.approx(expected)


def test_the_last_leg_estimates_from_what_it_has_left() -> None:
    tally = Tally([1, 2])
    tally.opened(1, 96)

    assert tally.standing(60, fps=12.0).eta_seconds == pytest.approx(3.0)
