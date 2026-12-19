"""Where the chain is cut so that one model runs on the card at a time."""

from __future__ import annotations

from typing import Any

from pipeline.render.legs import Leg, frames_per_frame, split


def upscale(target: int | None = None) -> dict[str, Any]:
    return {"kind": "upscale", "inference": {"scale": 2}, **({"target": target} if target else {})}


def interpolate(multiplier: int = 2) -> dict[str, Any]:
    return {"kind": "interpolate", "multiplier": multiplier}


def restore(*models: str) -> dict[str, Any]:
    return {
        "kind": "restore",
        **{mode: {"enabled": mode in models} for mode in ("deband", "denoise", "faces")},
    }


def shape(legs: list[Leg]) -> list[tuple[list[tuple[str, int | None]], bool, int]]:
    """Each leg as (what it is made of, whether it is saved, its frame multiplier)."""
    return [
        ([(step["kind"], step.get("passes")) for step in leg.steps], leg.saved, leg.multiplier)
        for leg in legs
    ]


def test_a_chain_with_no_model_is_one_leg_and_nothing_is_saved() -> None:
    step = restore("deband")

    assert shape(split([step], 1920, 1080)) == [([("restore", None)], False, 1)]


def test_a_chain_with_one_model_is_one_leg_and_nothing_is_saved() -> None:
    # What is cheap after the model goes with it: most chains are like this and write no pass.
    steps = [upscale(2160), restore("deband")]

    assert shape(split(steps, 1920, 1080)) == [([("upscale", None), ("restore", None)], False, 1)]


def test_what_is_cheap_before_the_first_model_goes_with_it() -> None:
    steps = [restore("deband"), upscale(2160)]

    assert shape(split(steps, 1920, 1080)) == [([("restore", None), ("upscale", None)], False, 1)]


def test_each_model_gets_a_leg_and_every_leg_but_the_last_is_saved() -> None:
    steps = [restore("denoise"), upscale(2160), interpolate(), restore("deband")]

    assert shape(split(steps, 1920, 1080)) == [
        ([("restore", None)], True, 1),
        ([("upscale", None)], True, 1),
        ([("interpolate", None), ("restore", None)], False, 2),
    ]


def test_an_upscale_in_two_passes_is_two_legs_and_the_first_takes_one_pass() -> None:
    step = upscale(2160)

    assert shape(split([step], 1280, 720)) == [
        ([("upscale", 1)], True, 1),
        ([("upscale", None)], False, 1),
    ]
    # From 1080p the model reaches 4K once: one leg, as before.
    assert shape(split([step], 1920, 1080)) == [([("upscale", None)], False, 1)]


def test_what_follows_a_two_pass_upscale_is_judged_at_the_size_it_ends_with() -> None:
    steps = [upscale(2160), interpolate()]

    assert shape(split(steps, 1280, 720)) == [
        ([("upscale", 1)], True, 1),
        ([("upscale", None)], True, 1),
        ([("interpolate", None)], False, 2),
    ]


def test_a_restore_step_runs_a_model_only_with_denoise_or_faces() -> None:
    assert shape(split([restore(), upscale(2160)], 1920, 1080)) == [
        ([("restore", None), ("upscale", None)], False, 1)
    ]
    assert shape(split([upscale(2160), restore("faces")], 1920, 1080)) == [
        ([("upscale", None)], True, 1),
        ([("restore", None)], False, 1),
    ]


def test_the_chain_writes_one_frame_per_frame_unless_it_interpolates() -> None:
    assert frames_per_frame([upscale(2160), restore("deband")]) == 1
    assert frames_per_frame([interpolate(2)]) == 2
    assert frames_per_frame([interpolate(2), interpolate(3)]) == 6
