"""Frame interpolation script template — follows the official vsmlrt.RIFEMerge
convention for single-input RIFE models (the `rife_v4.x.onnx` family takes one
11-channel tensor): RGB frame pair, GRAY timepoint mask, plus the meshgrid and
multiplier maps from get_rife_input(). The plugin concatenates the seven clips
along the channel axis, so order and formats must match the wrapper exactly.
RIFE v4.7+ models need dimensions divisible by 32 — the script pads and crops.
Optional scene detection via misc.SCDetect feeds the wrapper's FrameEval
handler so scene cuts are passed through instead of interpolated."""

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

import numpy as np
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

# RIFE v4.7+ works on dimensions divisible by 32 — pad, infer, crop back.
pad_h = (32 - clip.height % 32) % 32
pad_w = (32 - clip.width % 32) % 32
if pad_h:
    clip = clip.std.AddBorders(bottom=pad_h)
if pad_w:
    clip = clip.std.AddBorders(right=pad_w)

initial = core.std.Interleave([clip] * (multi - 1))
terminal = clip.std.DuplicateFrames(frames=clip.num_frames - 1).std.Trim(first=1)
terminal = core.std.Interleave([terminal] * (multi - 1))

if cfg.get("sceneDetection"):
    # Scene cuts live in the TIMEPOINT, not in a clip switch: RIFE at
    # timepoint 0 returns the held source frame exactly, so a 0 across a
    # cut replaces the garbage blend. The value is written per frame with
    # ModifyFrame — FrameEval returning clips (shared or derived) is
    # pathologically slow at these dimensions (~1 frame/minute), while
    # frame-returning ModifyFrame streams fine. tp_src must be a GRAY
    # carrier that keeps the SCDetect props; Interleave with (multi-1)
    # copies maps output frame k to pair k//(multi-1), like `initial`.
    tp_src = core.std.Interleave(
        [clip.std.ShufflePlanes(planes=[0], colorfamily=vs.GRAY)] * (multi - 1))

    def tp_write(n, f):
        fout = f.copy()
        plane = np.asarray(fout[0]) if vs.__api_version__.api_major == 4 else fout.get_write_array(0)
        plane[...] = 0.0 if f.props.get("_SceneChangeNext") else (n % (multi - 1) + 1) / multi
        return fout

    timepoint = core.std.ModifyFrame(tp_src, tp_src, tp_write)
else:
    timepoint = core.std.Interleave([
        clip.std.BlankClip(format=gray_format, color=i / multi, length=1)
        for i in range(1, multi)
    ]).std.Loop(clip.num_frames)

# vsmlrt.get_rife_input(): normalized meshgrid maps and their multipliers.
empty = clip.std.BlankClip(format=gray_format, length=1)

def meshgrid(frame, horizontal):
    fout = frame.copy()
    plane = np.asarray(fout[0]) if vs.__api_version__.api_major == 4 else fout.get_write_array(0)
    height, width = plane.shape
    for i in range(height):
        for j in range(width):
            plane[i, j] = 2 * j / (width - 1) - 1 if horizontal else 2 * i / (height - 1) - 1
    return fout

horizontal = core.std.ModifyFrame(
    empty, empty, lambda n, f: meshgrid(f, True)).std.Loop(clip.num_frames)
vertical = core.std.ModifyFrame(
    empty, empty, lambda n, f: meshgrid(f, False)).std.Loop(clip.num_frames)
multiplier_h = clip.std.BlankClip(format=gray_format, color=2 / (clip.width - 1))
multiplier_w = clip.std.BlankClip(format=gray_format, color=2 / (clip.height - 1))

infer = getattr(core, cfg["namespace"]).Model
inputs = [initial, terminal, timepoint, horizontal, vertical, multiplier_h, multiplier_w]
if cfg["namespace"].startswith("trt"):
    output = infer(inputs, engine_path=cfg["model"], num_streams=threading())
else:
    output = infer(inputs, network_path=cfg["model"])

# Per source frame i: [clip[i], output[(multi-1)*i + k] for each k] — the
# in-between frames in temporal order, for any multiplier. SelectEvery
# requires cycle ≥ 2, so 2x keeps the direct two-clip interleave.
if multi == 2:
    out = core.std.Interleave([clip, output])
else:
    out = core.std.Interleave([clip] + [output.std.SelectEvery(multi - 1, k) for k in range(multi - 1)])

if pad_h or pad_w:
    out = out.std.Crop(bottom=pad_h, right=pad_w)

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
    script_path.write_text(TEMPLATE.replace("{config_path}", str(config_path)), encoding="utf-8")
    return script_path


def temp_dir() -> Path:
    sep = "\\" if platform.system() == "Windows" else "/"
    return Path(tempfile.gettempdir() + sep + "enhancr")
