"""How a render that is not a job is told: what the app hears, and what stays in the log."""

from __future__ import annotations

import io
import json
from pathlib import Path

from pipeline.errors import CANCELLED, BackendError
from pipeline.jobs.render_channel import RenderChannel, retold
from pipeline.protocol import Channel, Done, Log, Progress, Response, Stage
from support.blocks import BLOCK

EXPORT = "e1e1e1e1-2222-4333-8444-555555555555"


def test_what_a_blocks_render_says_as_a_job_goes_out_about_the_block() -> None:
    out = io.StringIO()
    told = RenderChannel(Channel(out), "block", io.StringIO())

    told.send(Progress(BLOCK, 48, 96, 12.5, 4.0))
    told.send(Done(BLOCK, True))

    assert out.getvalue().splitlines() == [
        f'{{"type":"block.progress","blockId":"{BLOCK}","frame":48,"totalFrames":96,'
        '"fps":12.5,"etaSeconds":4.0}',
        f'{{"type":"block.done","blockId":"{BLOCK}","ok":true}}',
    ]


def test_a_blocks_log_and_stages_go_to_the_backends_own_log_not_the_wire() -> None:
    out, err = io.StringIO(), io.StringIO()
    told = RenderChannel(Channel(out), "block", err)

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


def test_an_export_is_told_everything_a_job_would_be_under_its_own_id() -> None:
    out, err = io.StringIO(), io.StringIO()
    told = RenderChannel(Channel(out), "export", err)

    told.send(Stage(EXPORT, "render", "Composing"))
    told.send(Log(EXPORT, "Pass 1 of 2 saved: 320×192, 24 frames, 3 MB"))
    told.send(Progress(EXPORT, 48, 96, 12.5, 4.0))
    told.send(Done(EXPORT, False, BackendError(CANCELLED, "Cancelled by the user")))

    assert [json.loads(line) for line in out.getvalue().splitlines()] == [
        {"type": "export.stage", "exportId": EXPORT, "stage": "render", "label": "Composing"},
        {
            "type": "export.log",
            "exportId": EXPORT,
            "line": "Pass 1 of 2 saved: 320×192, 24 frames, 3 MB",
        },
        {
            "type": "export.progress",
            "exportId": EXPORT,
            "frame": 48,
            "totalFrames": 96,
            "fps": 12.5,
            "etaSeconds": 4.0,
        },
        {
            "type": "export.done",
            "exportId": EXPORT,
            "ok": False,
            "error": {"code": "cancelled", "message": "Cancelled by the user"},
        },
    ]
    assert err.getvalue() == ""


def test_an_export_that_ended_keeps_its_file_and_a_block_never_has_one() -> None:
    made = Path("out") / "clip_enhancr.mkv"
    ended = Done(EXPORT, True, output=made)

    assert retold("export", ended) == Done(EXPORT, True, output=made, of="export")
    assert retold("block", Done(BLOCK, True, output=made)) == Done(BLOCK, True, of="block")


def test_the_answer_to_a_request_passes_through_as_it_was() -> None:
    out = io.StringIO()

    RenderChannel(Channel(out), "block", io.StringIO()).send(
        Response(1, True, result={"accepted": True})
    )

    assert out.getvalue() == '{"id":1,"ok":true,"result":{"accepted":true}}\n'
