"""What a block is asked for, turned into the job it runs — before anything is built."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

import pytest

from pipeline.errors import BAD_REQUEST, NOT_FOUND, BackendError
from pipeline.jobs import block
from support.blocks import BLOCK, FOLDER, RECIPE, UPSCALE, a_block

if TYPE_CHECKING:
    from pathlib import Path


def recorded_plan(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    """Stands in for the builder that needs the runtime: keeps what it was asked and answers an
    empty plan."""
    given: dict[str, Any] = {}

    def build(spec: dict[str, Any]) -> dict[str, Any]:
        given.update(spec)

        return {"jobId": spec["id"]}

    monkeypatch.setattr(block, "build_plan", build)

    return given


def test_a_block_is_a_job_over_the_stretch_it_takes_with_its_context(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    given = recorded_plan(monkeypatch)

    plan = block.build_block(a_block())

    assert given == {
        "id": BLOCK,
        "inputPath": "D:/videos/clip.mp4",
        "steps": [UPSCALE],
        "output": {
            "directory": FOLDER,
            "container": "mkv",
            "videoCodec": "h264",
            "quality": 20,
            "hardwareEncoder": True,
        },
        "preview": {"start": 46, "end": 146},
    }
    assert plan["block"] == {"index": 1, "recipe": RECIPE, "start": 48, "end": 144}


@pytest.mark.parametrize(
    ("index", "stretch", "own"),
    [
        (0, (0, 50), (0, 48)),  # nothing before the medium starts
        (1, (46, 146), (48, 144)),
        (2, (142, 240), (144, 240)),  # nor after it ends
    ],
)
def test_the_first_and_the_last_block_take_context_on_one_side_only(
    monkeypatch: pytest.MonkeyPatch, index: int, stretch: tuple[int, int], own: tuple[int, int]
) -> None:
    given = recorded_plan(monkeypatch)

    plan = block.build_block(a_block(index=index))

    assert (given["preview"]["start"], given["preview"]["end"]) == stretch
    assert (plan["block"]["start"], plan["block"]["end"]) == own


def test_a_block_past_the_last_is_refused_saying_how_many_the_medium_has(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    recorded_plan(monkeypatch)

    with pytest.raises(BackendError) as failure:
        block.build_block(a_block(index=3))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "Block 3 is not one of the 3 blocks the medium holds"


@pytest.mark.parametrize("asked", [3.0, True, "1", -1])
def test_an_index_that_is_not_a_whole_place_is_refused_as_one_more(
    monkeypatch: pytest.MonkeyPatch, asked: Any
) -> None:
    recorded_plan(monkeypatch)

    with pytest.raises(BackendError) as failure:
        block.build_block(a_block(index=asked))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == f"Block {asked!r} is not one of the 3 blocks the medium holds"


def test_a_medium_with_no_frames_is_refused_before_any_block_is_cut(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    recorded_plan(monkeypatch)

    with pytest.raises(BackendError) as failure:
        block.build_block(a_block(frameCount=0, index=0))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "The medium has no frames to cut its blocks by"


@pytest.mark.parametrize("field", ["fpsNum", "fpsDen"])
def test_a_medium_without_an_exact_rate_cannot_be_cut_into_blocks(
    monkeypatch: pytest.MonkeyPatch, field: str
) -> None:
    recorded_plan(monkeypatch)

    with pytest.raises(BackendError) as failure:
        block.build_block(a_block(**{field: 0}))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "The medium has no exact rate to cut its blocks by"


@pytest.mark.parametrize("field", ["recipe", "folder"])
def test_a_block_must_say_its_recipe_and_where_it_goes(
    monkeypatch: pytest.MonkeyPatch, field: str
) -> None:
    recorded_plan(monkeypatch)

    with pytest.raises(BackendError) as failure:
        block.build_block(a_block(**{field: ""}))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == f"The block does not say its {field}"


def test_a_block_whose_medium_is_gone_is_refused_by_name(tmp_path: Path) -> None:
    gone = tmp_path / "gone.mp4"

    with pytest.raises(BackendError) as failure:
        block.build_block(a_block(source=str(gone)))

    assert failure.value.code == NOT_FOUND
    assert failure.value.message == f"Input video not found: {gone}"
