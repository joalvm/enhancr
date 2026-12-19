"""The export's render: the canvas through one pipe, its sound cut from the media, one encoding.

The job queue renders its video alone and puts the source's sound back afterwards, untouched. An
export cannot: its sound is cut at the edge of every clip, so it is made by the same ffmpeg that
encodes the picture — the video is never encoded twice.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import partial
from typing import TYPE_CHECKING, Any

from .. import runtime
from ..encode.cut import Heard, cut
from ..encode.mux import MUXER, container_args
from ..encode.plan import RANGE_IN, color_args
from ..system.probe import Sound
from .encoder_select import write_file
from .pipe_run import CHAIN_SCRIPT, PipeRun, run_pipe
from .tally import Tally

if TYPE_CHECKING:
    import threading
    from pathlib import Path

    from ..encode.cut import Cut
    from ..processes.tree import ProcessTree
    from ..protocol import Outlet
    from .progress import Info

CANVAS_SCRIPT = CHAIN_SCRIPT.with_name("canvas.py")
CANVAS_PLAN = "canvas.json"
GRAPH = "sound.txt"


@dataclass(frozen=True, slots=True)
class Export:
    """What composing an export is given: its plan, the folder it works in, the file it writes
    until the whole one is there, what it says and how it is stopped."""

    plan: dict[str, Any]
    workspace: Path
    part: Path
    sink: tuple[Outlet, str]
    cancel: threading.Event


def compose(export: Export, tree: ProcessTree) -> None:
    """The canvas and its sound into the part file, through one pipe.

    VSPipe is given only what the canvas is made of. ffmpeg is given its graph by file
    (`-/filter_complex`), since it carries every clip's sound: a long timeline's does not fit in
    a command line, a file it always does."""
    (export.workspace / CANVAS_PLAN).write_text(
        json.dumps({key: export.plan[key] for key in ("canvas", "shots", "plugins")}),
        encoding="utf-8",
    )
    heard = sound(export)

    if heard is not None:
        (export.workspace / GRAPH).write_text(
            f"[0:v]{RANGE_IN}[v];" + heard.graph, encoding="utf-8"
        )

    run = PipeRun(
        export.workspace / CANVAS_PLAN,
        (export.part,),
        partial(command, export, heard),
        Tally([1]),
        0,
        export.sink,
        export.cancel,
        script=CANVAS_SCRIPT,
    )
    run_pipe(run, tree)


def sound(export: Export) -> Cut | None:
    """The export's sound as ffmpeg takes it; None when no medium of the project has any."""
    plan = export.plan
    said = plan["sound"]

    if said is None:
        return None

    return cut([Heard(**one) for one in plan["heard"]], Sound(**said), plan["output"]["container"])


def command(export: Export, heard: Cut | None, info: Info) -> tuple[list[str], str]:
    """ffmpeg's command once the canvas announced itself, and the codec family it writes. The
    picture comes from the pipe; the sound, when there is one, from the media read beside it."""
    output = export.plan["output"]
    video, family = write_file(runtime.ffmpeg_path(), output, info, export.sink)
    args = [str(runtime.ffmpeg_path()), "-y", "-loglevel", "error", "-i", "pipe:0"]

    if heard is None:
        args += ["-filter_complex", f"[0:v]{RANGE_IN}[v]", "-map", "[v]"]
    else:
        args += [flag for source in heard.inputs for flag in ("-i", source)]
        args += [
            "-/filter_complex",
            str(export.workspace / GRAPH),
            "-map",
            "[v]",
            "-map",
            "[a]",
            "-c:a",
            heard.codec,
        ]

    return (
        [
            *args,
            *video,
            *color_args(info.matrix, info.transfer, info.primaries),
            *container_args(output["container"], family),
            "-f",
            MUXER[output["container"]],
            str(export.part),
        ],
        family,
    )
