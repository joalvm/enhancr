"""How an export is written: the canvas and its sound through one ffmpeg, encoded once."""

from __future__ import annotations

import io
import json
import threading
from dataclasses import replace
from pathlib import Path
from typing import TYPE_CHECKING, Any

from pipeline import runtime
from pipeline.jobs import compose
from pipeline.jobs import encoder_select as picking
from pipeline.jobs.compose import Export, command
from pipeline.jobs.progress import Info
from pipeline.processes.tree import ProcessTree
from pipeline.protocol import Channel

if TYPE_CHECKING:
    import pytest

    from pipeline.jobs.pipe_run import PipeRun

INFO = Info(
    frames=96,
    width=160,
    height=96,
    fps_num=24,
    fps_den=1,
    format="YUV420P8",
    matrix="709",
    transfer=1,
    primaries=1,
)
COLOR = [
    "-colorspace",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_range",
    "tv",
]
HEARD = [
    {"start": 2.0, "end": 4.0, "source": "D:/videos/clip.mp4"},
    {"start": 10.0, "end": 11.0, "source": "D:/videos/other.mp4"},
]
GRAPH = (
    "[0:v]setrange=tv[v];"
    "[1:a]atrim=start=2:end=4,apad=whole_dur=2,asetpts=PTS-STARTPTS,"
    "aformat=sample_rates=48000:channel_layouts=stereo[a0];"
    "[2:a]atrim=start=10:end=11,apad=whole_dur=1,asetpts=PTS-STARTPTS,"
    "aformat=sample_rates=48000:channel_layouts=stereo[a1];"
    "[a0][a1]concat=n=2:v=0:a=1[a]"
)
VIDEO = ["-c:v", "libx264", "-crf", "20", "-preset", "fast", "-pix_fmt", "yuv420p"]
# The card's own encoder, whose name says the family it writes.
NVENC = ["-c:v", "h264_nvenc", "-rc", "vbr", "-cq", "20", "-pix_fmt", "yuv420p"]


def an_export(**plan: Any) -> Export:
    """An export ready to be composed: two clips of two media, written as MP4."""
    fields: dict[str, Any] = {
        "output": {
            "directory": "D:/videos/out",
            "container": "mp4",
            "videoCodec": "h264",
            "quality": 20,
            "hardwareEncoder": True,
        },
        "heard": HEARD,
        "sound": {"sample_rate": 48000, "channels": 2},
        "canvas": {"width": 160, "height": 96, "fpsNum": 24, "fpsDen": 1},
        "shots": [{"path": "D:/videos/clip.mp4", "first": 48, "count": 96, "framing": {}}],
        "plugins": {"lsmas": "D:/runtime/plugins/LSMASHSource.dll"},
    }

    return Export(
        {**fields, **plan},
        Path("D:/temp/enhancr-1"),
        Path("D:/videos/out/cut_enhancr.part.mkv"),
        (Channel(io.StringIO()), "export"),
        threading.Event(),
    )


def this_machine_writes(monkeypatch: pytest.MonkeyPatch, encoder: str) -> None:
    """ffmpeg is not asked what it can do, nor started: its name is the word `ffmpeg`."""
    monkeypatch.setattr(picking, "pick_encoder", lambda *_args, **_options: (encoder, "yuv420p"))
    monkeypatch.setattr(runtime, "ffmpeg_path", lambda: Path("ffmpeg"))


def test_the_canvas_and_its_sound_go_through_one_ffmpeg_into_the_part_file(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    this_machine_writes(monkeypatch, "h264_nvenc")
    export = an_export()

    ffmpeg, family = command(export, compose.sound(export), INFO)

    assert ffmpeg == [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-i",
        "D:/videos/clip.mp4",
        "-i",
        "D:/videos/other.mp4",
        "-/filter_complex",
        str(export.workspace / "sound.txt"),
        "-map",
        "[v]",
        "-map",
        "[a]",
        "-c:a",
        "aac",
        *NVENC,
        *COLOR,
        "-movflags",
        "+faststart",
        "-f",
        "mp4",
        str(export.part),
    ]
    assert family == "h264"


def test_the_part_file_asks_of_its_container_what_the_codec_it_writes_needs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    this_machine_writes(monkeypatch, "hevc_nvenc")
    export = an_export()

    ffmpeg, family = command(export, compose.sound(export), INFO)

    assert family == "hevc"
    assert ffmpeg[-7:] == [
        "-movflags",
        "+faststart",
        "-tag:v",
        "hvc1",
        "-f",
        "mp4",
        str(export.part),
    ]


def test_a_project_whose_media_have_no_sound_gives_ffmpeg_the_canvas_alone(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    this_machine_writes(monkeypatch, "libx264")
    export = an_export(heard=[{"start": 2.0, "end": 4.0, "source": None}], sound=None)

    assert compose.sound(export) is None

    ffmpeg, _ = command(export, compose.sound(export), INFO)

    assert ffmpeg == [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        "pipe:0",
        "-filter_complex",
        "[0:v]setrange=tv[v]",
        "-map",
        "[v]",
        *VIDEO,
        *COLOR,
        "-movflags",
        "+faststart",
        "-f",
        "mp4",
        str(export.part),
    ]


def test_the_canvas_is_run_by_its_own_script_from_its_own_plan_and_the_graph_is_a_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    this_machine_writes(monkeypatch, "libx264")
    export = replace(an_export(), workspace=tmp_path)
    asked: list[PipeRun] = []

    def no_processes(run: PipeRun, _tree: ProcessTree) -> tuple[Info, str]:
        asked.append(run)
        return run.encode(INFO)

    monkeypatch.setattr(compose, "run_pipe", no_processes)
    tree = ProcessTree()

    try:
        compose.compose(export, tree)  # no process is ever put inside: none is started
    finally:
        tree.close()

    run = asked[0]
    assert run.script == compose.CANVAS_SCRIPT
    assert run.files == (export.part,)
    assert run.plan_path == tmp_path / "canvas.json"
    assert json.loads(run.plan_path.read_text(encoding="utf-8")) == {
        "canvas": export.plan["canvas"],
        "shots": export.plan["shots"],
        "plugins": export.plan["plugins"],
    }
    assert (tmp_path / "sound.txt").read_text(encoding="utf-8") == GRAPH
