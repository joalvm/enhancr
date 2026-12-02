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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # noqa: E402 — the steps are siblings of this file

from vapoursynth import core  # noqa: E402

import color as color_tags  # noqa: E402
import steps  # noqa: E402

# `plan` is the path the backend passes through --arg: one read for the whole render.
with open(os.path.abspath(plan), encoding="utf-8") as plan_file:  # noqa: S601 — the path is the backend's own, in a private workspace
    PLAN = json.load(plan_file)

core.num_threads = max(1, os.cpu_count() // 2)

# Libraries a plugin resolves by name but VapourSynth's loader cannot find
# (it searches a restricted path) are loaded from the runtime first.
for library in PLAN.get("preload", []):
    ctypes.WinDLL(library)

SOURCE = steps.load(PLAN)
COLOR = color_tags.Color.of(SOURCE)

clip = SOURCE
for step in PLAN["steps"]:
    clip = steps.apply(step, clip, COLOR, SOURCE)

clip = steps.finish(clip, SOURCE, COLOR)
steps.announce(clip, SOURCE, COLOR)
clip.set_output()
