"""Frame interpolation script template — adapted from enhancr `rife_trt.py`:
RIFE-style timepoint/scale constant inputs, optional scene detection via
misc.SCDetect, fp32 for ONNX runtimes and fp16 for TensorRT engines. The RIFE
input graph is constant across backends — only the plugin namespace and model
path change. ONNX runtimes take no scale/stream knobs; TensorRT engines do."""

from __future__ import annotations

import json
import platform
import tempfile
from pathlib import Path

TEMPLATE = '''\
# -*- coding: utf-8 -*-
import json
import sys
from multiprocessing import cpu_count

import vapoursynth as vs
from vapoursynth import core

core.num_threads = max(1, cpu_count() // 2)

with open(r"{config_path}", encoding="utf-8") as config_file:
    cfg = json.load(config_file)

core.std.LoadPlugin(path=cfg["lsmas"])
core.std.LoadPlugin(path=cfg["plugin"])

clip = core.lsmas.LWLibavSource(source=cfg["file"], cache=0)

def threading():
    return min(int(cfg.get("streams", 4)), cpu_count())

if cfg.get("sceneDetection"):
    core.std.LoadPlugin(path=cfg["misc"])
    clip = core.misc.SCDetect(clip=clip, threshold=float(cfg["sceneThreshold"]))

half = bool(cfg.get("fp16", False))
rgb_format = vs.RGBH if half else vs.RGBS
gray_format = vs.GRAYH if half else vs.GRAYS

multi = int(cfg.get("multiplier", 2))

clip = vs.core.resize.Bicubic(clip, format=rgb_format, matrix_in_s="709")

initial = core.std.Interleave([clip] * (multi - 1))
terminal = clip.std.DuplicateFrames(frames=clip.num_frames - 1).std.Trim(first=1)
terminal = core.std.Interleave([terminal] * (multi - 1))
timepoint = core.std.Interleave([
    clip.std.BlankClip(format=gray_format, color=i / multi, length=1)
    for i in range(1, multi)
]).std.Loop(clip.num_frames)
scale = core.std.Interleave([
    clip.std.BlankClip(format=gray_format, color=1.0, length=1)
    for i in range(1, multi)
]).std.Loop(clip.num_frames)

infer = getattr(core, cfg["namespace"]).Model
inputs = [initial, terminal, timepoint, scale]
if cfg["namespace"] == "trt":
    output = infer(inputs, engine_path=cfg["model"], scale=1.0,
                   num_streams=threading())
else:
    output = infer(inputs, network_path=cfg["model"])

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
    script_path = tmp_dir / "interpolate.py"
    script_path.write_text(TEMPLATE.format(config_path=config_path), encoding="utf-8")
    return script_path


def temp_dir() -> Path:
    sep = "\\" if platform.system() == "Windows" else "/"
    return Path(tempfile.gettempdir() + sep + "enhancr")
