"""What the backend writes, line by line: the codec is pure, so every message can be checked."""

from __future__ import annotations

from pipeline.errors import CANCELLED, BackendError
from pipeline.protocol import BlockDone, BlockProgress, encode


def test_a_blocks_progress_is_told_under_the_blocks_own_id() -> None:
    told = BlockProgress("b-1", 48, 96, 12.5, 4.0)

    assert encode(told) == (
        '{"type":"block.progress","blockId":"b-1","frame":48,"totalFrames":96,'
        '"fps":12.5,"etaSeconds":4.0}'
    )


def test_a_block_that_ended_well_says_that_and_nothing_more() -> None:
    assert encode(BlockDone("b-1", True)) == '{"type":"block.done","blockId":"b-1","ok":true}'


def test_a_block_that_failed_says_why_with_its_code() -> None:
    failed = BlockDone("b-1", False, BackendError(CANCELLED, "Cancelled by the user"))

    assert encode(failed) == (
        '{"type":"block.done","blockId":"b-1","ok":false,'
        '"error":{"code":"cancelled","message":"Cancelled by the user"}}'
    )
