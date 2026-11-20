"""TensorRT interpolation script template — adapted from enhancr
`rife_trt.py`: RIFE with timepoint/scale constant inputs, scene detection via
misc.SCDetect, frameskip guard via VMAF, fp16 I/O, N streams."""

from __future__ import annotations

import json
from pathlib import Path

TEMPLATE = '''\
# -*- coding: utf-8 -*-
import json
import os
import sys
from multiprocessing import cpu_count

import vapoursynth as vs
from vapoursynth import core

core.num_threads = max(1, cpu_count() // 2)

cfg = json.load(open(r"{config_path}", encoding="utf-8"))

plugin = os.path.join(os.getcwd(), "vstrt.dll")
core.std.LoadPlugin(path=plugin)

clip = core.lsmas.LWLibavSource(source=cfg["file"], cache=0)

def threading():
    return min(int(cfg["streams"]), cpu_count())

if cfg["frameskip"]:
    offs1 = core.std.BlankClip(clip, length=1) + clip[:-1]
    offs1 = core.std.CopyFrameProps(offs1, clip)
    clip = core.vmaf.Metric(clip, offs1, 2)

if cfg["sceneDetection"]:
    clip = core.misc.SCDetect(clip=clip, threshold=cfg["sceneThreshold"])

multi = int(cfg.get("multiplier", 2))

clip = vs.core.resize.Bicubic(clip, format=vs.RGBH, matrix_in_s="709")

initial = core.std.Interleave([clip] * (multi - 1))
terminal = clip.std.DuplicateFrames(frames=clip.num_frames - 1).std.Trim(first=1)
terminal = core.std.Interleave([terminal] * (multi - 1))
timepoint = core.std.Interleave([
    clip.std.BlankClip(format=vs.GRAYH, color=i / multi, length=1)
    for i in range(1, multi)
]).std.Loop(clip.num_frames)
scale = core.std.Interleave([
    clip.std.BlankClip(format=vs.GRAYH, color=1.0, length=1)
    for i in range(1, multi)
]).std.Loop(clip.num_frames)

output = core.trt.Model([initial, terminal, timepoint, scale],
                        engine_path=cfg["engine"],
                        num_streams=threading())

out = core.std.Interleave([clip, output])

if out.height % 2 != 0:
    out = core.std.AddBorders(out, bottom=1)
if out.width % 2 != 0:
    out = core.std.AddBorders(out, right=1)

out = vs.core.resize.Bicubic(out, format=vs.YUV420P8, matrix_s="709")

print("enhancr output ready", file=sys.stderr)
out.set_output()
'''


def write_script(tmp_dir: Path, config: dict) -> Path:
    tmp_dir.mkdir(parents=True, exist_ok=True)
    config_path = tmp_dir / "vfi-config.json"
    config_path.write_text(json.dumps(config), encoding="utf-8")
    script_path = tmp_dir / "interpolate_trt.py"
    script_path.write_text(TEMPLATE.format(config_path=config_path), encoding="utf-8")
    return script_path
