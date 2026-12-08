"""An export end to end: the real backend, a real clip, the real runtime.

Two clips of one synthetic clip come out as one file: as long as the two together, each frame
showing the frame of the medium its clip was cut from, and the sound where it was when the clip
was cut — and nothing of it is said as a job's.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pytest

from support.backend import Backend, running_processes
from support.blocks import a_block
from support.clips import (
    audio_of,
    dimensions,
    fps_of,
    frame_luma,
    frames_of,
    gray_frames,
    loudness,
    make_clip,
)
from support.projects import EXPORT, FIT, MEDIA, a_clip, a_medium, a_project, a_track, an_export
from test_job import INTERPOLATE, UPSCALE

pytestmark = [
    pytest.mark.gpu,
    pytest.mark.skipif(
        not Path(__file__)
        .resolve()
        .parents[3]
        .joinpath("runtime", "vs-portable", "VSPipe.exe")
        .exists(),
        reason="runtime/ is not installed",
    ),
]

CLIPS = [f"00000000-0000-4000-8000-{index:012d}" for index in range(8)]
# Smaller than the canvas, centred: rows 0–9 and 86–95, columns 0–15 and 144–159 stay black.
SHRUNK = {"zoom": 0.8, "x": 0, "y": 0}


def medium_of(path: Path, **given: Any) -> dict[str, Any]:
    """The project's medium, as the app's probe would have described it: the 5:3 clip
    of the tests."""
    return a_medium(path=str(path), name=path.name, **given)


def asked(
    medium: dict[str, Any],
    clips: list[tuple[int, int]],
    out: Path,
    *,
    steps: list[dict[str, Any]] | None = None,
    processed: dict[str, str] | None = None,
    canvas: dict[str, int] | None = None,
    framing: dict[str, float] | None = None,
    **written: Any,
) -> dict[str, Any]:
    """The project asked of the backend as one file: these stretches of one medium, in this order,
    on a canvas of the medium's own size and rate unless said otherwise."""
    project = a_project(
        media=[medium],
        canvas=canvas or {key: medium[key] for key in ("width", "height", "fpsNum", "fpsDen")},
        tracks=a_track(
            *[
                a_clip(
                    id=CLIPS[index],
                    sourceStart=start,
                    sourceEnd=end,
                    framing=dict(framing or FIT),
                )
                for index, (start, end) in enumerate(clips)
            ]
        ),
        steps=steps or [],
        output={
            "directory": str(out),
            "container": "mkv",
            "videoCodec": "auto",
            "quality": 18,
            "hardwareEncoder": True,
            **written,
        },
    )

    return an_export(project=project, processed=processed or {})


def run_export(backend: Backend, export: dict[str, Any]) -> dict[str, Any]:
    """Asks for the export and waits for how it ended."""
    request_id = backend.request("export.run", export=export)

    assert backend.reply_to(request_id, timeout=15)["ok"] is True, "".join(backend.stderr)

    return backend.wait_for(lambda message: message.get("type") == "export.done", timeout=240)


def picture(path: Path) -> np.ndarray:
    """Each frame's luma plane, as the file stores it: one row per canvas row."""
    width, height = dimensions(path)

    return gray_frames(path, as_stored=True).reshape(-1, height, width)


def refused(backend: Backend, export: dict[str, Any]) -> dict[str, Any]:
    request_id = backend.request("export.run", export=export)
    return backend.reply_to(request_id, timeout=15)


@pytest.mark.parametrize(
    ("clips", "shows", "beep"),
    [
        (((12, 48), (60, 96)), [*range(12, 48), *range(60, 96)], (12, 24)),
        (((60, 96), (12, 48)), [*range(60, 96), *range(12, 48)], (48, 60)),
    ],
)
def test_two_clips_of_a_medium_come_out_as_one_file_with_their_sound_where_each_was_cut(
    tmp_path: Path, clips: tuple[tuple[int, int], ...], shows: list[int], beep: tuple[int, int]
) -> None:
    """The medium counts its frames in its luma and beeps from its second 1.0 to 1.5: a clip cut
    from it keeps both, wherever on the timeline it lands."""
    source = make_clip(
        tmp_path / "medium.mkv",
        pattern="counter",
        seconds=4,
        video="ffv1",
        audio="pcm_s16le",
        sound="beep",
    )
    out = tmp_path / "out"

    with Backend() as backend:
        done = run_export(
            backend, asked(medium_of(source, frameCount=96), clips, out, framing=SHRUNK)
        )

    assert done["ok"] is True, f"{done.get('error')}\n{''.join(backend.stderr)}"
    written = out / "medium_enhancr.mkv"
    assert done["output"] == {"path": str(written), "bytes": written.stat().st_size}
    assert sorted(path.name for path in out.iterdir()) == [written.name]
    # Told as an export, from its one stage to its last word — and never as a job.
    assert [message for message in backend.messages if message.get("type") == "export.stage"] == [
        {"type": "export.stage", "exportId": EXPORT, "stage": "render", "label": "Composing"}
    ]
    assert any(
        message.get("type") == "export.progress" and message.get("totalFrames") == 72
        for message in backend.messages
    )
    assert not any("jobId" in message for message in backend.messages)

    luma = picture(written)
    assert len(luma) == len(shows)  # the two clips together, and not a frame more
    assert luma[:, 4, :] == pytest.approx(
        16, abs=1
    )  # what shows no clip: black, as limited range writes it
    assert luma[:, 91, :] == pytest.approx(16, abs=1)
    assert luma[:, 48, 4] == pytest.approx(16, abs=1)
    assert luma[:, 48, 80] == pytest.approx(shows, abs=1)

    heard = loudness(written)
    assert len(heard) == len(shows)
    assert min(heard[beep[0] + 2 : beep[1] - 1]) > 0.2
    assert max([*heard[: beep[0] - 1], *heard[beep[1] + 1 :]]) < 0.02


def test_clips_of_a_chain_that_makes_more_frames_come_from_the_masters_at_that_rate(
    tmp_path: Path,
) -> None:
    """An upscale and an interpolation: the block's master is twice the medium's size and holds
    two frames of each — and the export is cut from it, not from the medium."""
    source = make_clip(tmp_path / "counter.avi", pattern="counter", video="lossless", seconds=2)
    folder = tmp_path / "processed"
    out = tmp_path / "out"
    block = a_block(
        source=str(source),
        folder=str(folder),
        frameCount=48,
        index=0,
        steps=[UPSCALE, INTERPOLATE],
    )

    with Backend() as backend:
        request_id = backend.request("blocks.process", block=block)

        assert backend.reply_to(request_id, timeout=15)["ok"] is True, "".join(backend.stderr)
        processed = backend.wait_for(
            lambda message: message.get("type") == "block.done", timeout=240
        )
        assert processed["ok"] is True, f"{processed.get('error')}\n{''.join(backend.stderr)}"

        done = run_export(
            backend,
            asked(
                medium_of(source, frameCount=48),
                [(12, 36)],
                out,
                steps=[UPSCALE, INTERPOLATE],
                processed={MEDIA: str(folder)},
            ),
        )

    assert done["ok"] is True, f"{done.get('error')}\n{''.join(backend.stderr)}"
    written = out / "counter_enhancr.mkv"
    assert frames_of(written) == 48  # twenty-four of the medium, two frames of each
    assert fps_of(written) == 48
    assert audio_of(written) == []  # the medium has no sound: the file gets no track
    luma = frame_luma(written)
    assert luma[[0, -1]] == pytest.approx([12, 35.5], abs=3)
    assert np.all(np.diff(luma) > -1)  # the frames between are the ones between, in order


def test_an_export_stopped_while_it_composes_leaves_no_file(tmp_path: Path) -> None:
    source = make_clip(tmp_path / "big.mp4", pattern="testsrc2", size=(1920, 1080), seconds=6)
    out = tmp_path / "out"

    with Backend() as backend:
        request_id = backend.request(
            "export.run",
            export=asked(
                medium_of(source, width=1920, height=1080, frameCount=144),
                [(0, 144)],
                out,
                videoCodec="hevc",
                hardwareEncoder=False,  # the slow encoder: there is something left to stop
            ),
        )

        assert backend.reply_to(request_id, timeout=15)["ok"] is True, "".join(backend.stderr)
        backend.wait_for(lambda message: message.get("type") == "export.progress")

        stop = backend.request("export.cancel", exportId=EXPORT)

        assert backend.reply_to(stop, timeout=15)["result"] == {"cancelled": True}
        done = backend.wait_for(lambda message: message.get("type") == "export.done", timeout=60)

    assert done == {
        "type": "export.done",
        "exportId": EXPORT,
        "ok": False,
        "error": {"code": "cancelled", "message": "Cancelled by the user"},
    }
    assert not out.exists() or list(out.iterdir()) == []
    assert running_processes("VSPipe.exe", "ffmpeg.exe") == []


def test_what_an_export_cannot_cut_is_refused_when_asked_before_anything_runs(
    tmp_path: Path,
) -> None:
    source = make_clip(tmp_path / "medium.mkv", pattern="counter", seconds=4, video="ffv1")
    medium = medium_of(source, frameCount=96)
    out = tmp_path / "out"

    with Backend() as backend:
        other_canvas = refused(
            backend,
            asked(
                medium,
                [(12, 48)],
                out,
                canvas={"width": 320, "height": 96, "fpsNum": 24, "fpsDen": 1},
            ),
        )
        never_processed = refused(
            backend, asked(medium, [(12, 48)], out, steps=[UPSCALE], processed={})
        )
        block_missing = refused(
            backend,
            asked(medium, [(12, 48)], out, steps=[UPSCALE], processed={MEDIA: str(tmp_path)}),
        )

    assert other_canvas["error"] == {
        "code": "bad-request",
        "message": "medium.mkv is 160×96 at 24 fps and the canvas is 320×96 at 24 fps "
        "— a project cannot mix them",
    }
    assert never_processed["error"] == {
        "code": "bad-request",
        "message": "medium.mkv has improvements and no processed material to cut from",
    }
    assert block_missing["error"] == {
        "code": "not-found",
        "message": "Block 0 of medium.mkv is not processed yet",
    }
    assert not any(message.get("type") == "export.done" for message in backend.messages)
    assert not out.exists()
