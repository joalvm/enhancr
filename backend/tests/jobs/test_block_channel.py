"""How a block's render is told: what the app hears about the block, and what stays in the log."""

from __future__ import annotations

import io

from pipeline.errors import CANCELLED, BackendError
from pipeline.jobs.block_channel import BlockChannel
from pipeline.protocol import Channel, Done, Log, Progress, Response, Stage
from support.blocks import BLOCK


def test_what_a_blocks_render_says_as_a_job_goes_out_about_the_block() -> None:
    out = io.StringIO()
    told = BlockChannel(Channel(out), io.StringIO())

    told.send(Progress(BLOCK, 48, 96, 12.5, 4.0))
    told.send(Done(BLOCK, True))

    assert out.getvalue().splitlines() == [
        f'{{"type":"block.progress","blockId":"{BLOCK}","frame":48,"totalFrames":96,'
        '"fps":12.5,"etaSeconds":4.0}',
        f'{{"type":"block.done","blockId":"{BLOCK}","ok":true}}',
    ]


def test_a_blocks_log_and_stages_go_to_the_backends_own_log_not_the_wire() -> None:
    out, err = io.StringIO(), io.StringIO()
    told = BlockChannel(Channel(out), err)

    told.send(Log(BLOCK, "Pass 1 of 2 saved: 320×192, 24 frames, 3 MB"))
    told.send(Stage(BLOCK, "render", "Rendering"))
    told.send(Done(BLOCK, False, BackendError(CANCELLED, "Cancelled by the user")))

    assert err.getvalue().splitlines() == [
        f"Block {BLOCK}: Pass 1 of 2 saved: 320×192, 24 frames, 3 MB",
        f"Block {BLOCK}: Rendering",
    ]
    assert out.getvalue() == (
        f'{{"type":"block.done","blockId":"{BLOCK}","ok":false,'
        '"error":{"code":"cancelled","message":"Cancelled by the user"}}\n'
    )


def test_the_answer_to_a_request_passes_through_as_it_was() -> None:
    out = io.StringIO()

    BlockChannel(Channel(out), io.StringIO()).send(Response(1, True, result={"accepted": True}))

    assert out.getvalue() == '{"id":1,"ok":true,"result":{"accepted":true}}\n'
