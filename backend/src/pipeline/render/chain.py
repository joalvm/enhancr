"""VSPipe's entry: builds one clip from a plan — the source, then each step in order.

    VSPipe --arg plan=<resolved plan.json> -c y4m -p chain.py -

Runs on VSPipe's embedded Python, which carries numpy and the API-3 core the
vs-mlrt plugins need. The backend writes the plan with every path resolved;
nothing here decides policy, it only composes clips.
"""

import ctypes
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import color as color_tags
import steps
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

LOADED = steps.load(PLAN)
RANGE = PLAN.get("range")

# A preview renders one stretch of the source, the chain unchanged.
SOURCE = LOADED[RANGE[0] : min(RANGE[1], LOADED.num_frames)] if RANGE else LOADED

COLOR = color_tags.Color.of(SOURCE)

clip = SOURCE
for step in PLAN["steps"]:
    clip = steps.apply(step, clip, COLOR, SOURCE)

clip = steps.finish(clip, SOURCE, COLOR)
steps.announce(clip, SOURCE, COLOR)
clip.set_output()
