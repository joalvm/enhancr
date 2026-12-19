"""VSPipe's entry for an export: every clip's stretch placed on the canvas and joined.

    VSPipe --arg plan=<canvas.json> -c y4m -p canvas.py -

Nothing is processed here. The plan names the files to read — a medium's own, or the masters of
its processed blocks — the frames each clip takes from them and where its framing puts them. The
announcement is the chain's own: the export's ffmpeg is configured with it.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

# VSPipe runs this file by its path, so the modules it needs are put on the path by hand: the
# package the timeline belongs to, and the chain's folder, whose modules import one another as
# neighbours.
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import color as color_tags
import steps
import vapoursynth as vs
from framing import place
from vapoursynth import core

from pipeline.render.timeline import Framing, Size, shown

# `plan` is injected into globals by VSPipe via `--arg plan=<path>`.
PLAN_PATH: str = globals()["plan"]
with open(os.path.abspath(PLAN_PATH), encoding="utf-8") as plan_file:
    PLAN = json.load(plan_file)

core.num_threads = max(1, (os.cpu_count() or 2) // 2)
core.std.LoadPlugin(path=PLAN["plugins"]["lsmas"])

CANVAS = Size(PLAN["canvas"]["width"], PLAN["canvas"]["height"])
OPENED = [core.lsmas.LWLibavSource(source=taken["path"], cache=0) for taken in PLAN["shots"]]

for clip, taken in zip(OPENED, PLAN["shots"], strict=True):
    last = taken["first"] + taken["count"]

    if clip.num_frames < last:
        raise ValueError(
            f"{taken['path']} holds {clip.num_frames} frames; the export takes up to frame {last}"
        )


def piece(clip: vs.VideoNode, taken: dict[str, Any]) -> vs.VideoNode:
    """One clip's stretch of its file, painted on the canvas where its framing shows it."""
    size = Size(clip.width, clip.height)
    framing = Framing(**taken["framing"])

    return place(
        clip[taken["first"] : taken["first"] + taken["count"]], shown(framing, size, CANVAS), CANVAS
    )


pieces = [piece(clip, taken) for clip, taken in zip(OPENED, PLAN["shots"], strict=True)]

# Every piece is the canvas now: joined, they are the timeline — at the canvas's own rate, since
# the chain may have made more frames of a second than the medium had.
canvas = core.std.Splice(pieces) if len(pieces) > 1 else pieces[0]
canvas = core.std.AssumeFPS(
    canvas, fpsnum=PLAN["canvas"]["fpsNum"], fpsden=PLAN["canvas"]["fpsDen"]
)

# The first clip's file says what the file ends as: the layout and depth of the medium it came
# from, and the color its frames were tagged with.
FIRST = OPENED[0]
COLOR = color_tags.Color.of(FIRST)

clip = steps.finish(canvas, FIRST, COLOR)
steps.announce(clip, FIRST, COLOR)
clip.set_output()
