"""What the backend writes, line by line: the codec is pure, so every message can be checked."""

from __future__ import annotations

import json
from typing import TYPE_CHECKING

from pipeline.errors import CANCELLED, BackendError
from pipeline.protocol import Done, Log, Progress, Stage, encode

if TYPE_CHECKING:
    from pathlib import Path

MEASURED = '"frame":48,"totalFrames":96,"fps":12.5,"etaSeconds":4.0'


def test_how_far_work_is_goes_out_under_the_id_of_whatever_is_being_done() -> None:
    job = Progress("x-1", 48, 96, 12.5, 4.0)
    block = Progress("x-1", 48, 96, 12.5, 4.0, of="block")
    export = Progress("x-1", 48, 96, 12.5, 4.0, of="export")

    assert encode(job) == f'{{"type":"job.progress","jobId":"x-1",{MEASURED}}}'
    assert encode(block) == f'{{"type":"block.progress","blockId":"x-1",{MEASURED}}}'
    assert encode(export) == f'{{"type":"export.progress","exportId":"x-1",{MEASURED}}}'


def test_an_export_is_told_its_stage_and_what_it_says_the_way_a_job_is() -> None:
    stage = Stage("x-1", "render", "Composing", of="export")
    line = Log("x-1", "Saved to D:/out/clip_enhancr.mkv", of="export")

    assert encode(stage) == (
        '{"type":"export.stage","exportId":"x-1","stage":"render","label":"Composing"}'
    )
    assert encode(line) == (
        '{"type":"export.log","exportId":"x-1","line":"Saved to D:/out/clip_enhancr.mkv"}'
    )


def test_a_block_that_ended_well_says_that_and_nothing_more() -> None:
    assert (
        encode(Done("b-1", True, of="block")) == '{"type":"block.done","blockId":"b-1","ok":true}'
    )


def test_a_block_that_failed_says_why_with_its_code() -> None:
    failed = Done("b-1", False, BackendError(CANCELLED, "Cancelled by the user"), of="block")

    assert encode(failed) == (
        '{"type":"block.done","blockId":"b-1","ok":false,'
        '"error":{"code":"cancelled","message":"Cancelled by the user"}}'
    )


def test_an_export_that_ended_names_its_file_and_how_big_it_came_out(tmp_path: Path) -> None:
    made = tmp_path / "clip_enhancr.mkv"
    made.write_bytes(b"0" * 2048)

    told = json.loads(encode(Done("x-1", True, output=made, of="export")))

    assert told == {
        "type": "export.done",
        "exportId": "x-1",
        "ok": True,
        "output": {"path": str(made), "bytes": 2048},
    }
