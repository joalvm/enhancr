"""VSPipe's entry: builds one clip from a leg's plan — where it starts, then each step in order.

    VSPipe --arg plan=<resolved leg.json> -c y4m -p chain.py -

Runs on VSPipe's embedded Python, which carries numpy and the API-3 core the
vs-mlrt plugins need. The backend writes the plan with every path resolved;
nothing here decides policy, it only composes clips.

The first leg of a job starts at the video. The next ones start at the pass
the leg before saved to disk, which the plan names in `entry`; the video is
still read for what does not change from leg to leg — its color, the format
the file ends with and the facts the backend is told before the first frame.
"""

import ctypes
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import color as color_tags
import steps
import vapoursynth as vs
from vapoursynth import core

# `plan` is injected into globals by VSPipe via `--arg plan=<path>`.
PLAN_PATH: str = globals()["plan"]
with open(os.path.abspath(PLAN_PATH), encoding="utf-8") as plan_file:
    PLAN = json.load(plan_file)

core.num_threads = max(1, (os.cpu_count() or 2) // 2)

# Libraries a plugin resolves by name but VapourSynth's loader cannot find
# (it searches a restricted path) are loaded from the runtime first.
for library in PLAN.get("preload", []):
    ctypes.WinDLL(library)

VIDEO = steps.load(PLAN)
SAVED = PLAN.get("entry")
RANGE = PLAN.get("range")


def first_leg(video: vs.VideoNode, span: list[int] | None) -> vs.VideoNode:
    """The video, whole — or one stretch of it for a preview, the chain unchanged."""
    if span:
        return video[span[0] : min(span[1], video.num_frames)]

    return video


# A leg that is not the first starts at the pass the leg before saved, not at the video.
SOURCE = steps.resume(SAVED, VIDEO.get_frame(0)) if SAVED else first_leg(VIDEO, RANGE)

COLOR = color_tags.Color.of(SOURCE)

clip = SOURCE
for step in PLAN["steps"]:
    clip = steps.apply(step, clip, COLOR, SOURCE)

clip = steps.finish(clip, VIDEO, COLOR)
steps.announce(clip, VIDEO, COLOR)
clip.set_output()
