"""TensorRT upscale script template — adapted from the original enhancr
`cugan_trt.py`, kept in spirit: LWLibavSource reads the video directly,
vs-trt infers with N concurrent streams and optional tiling, fp16 I/O when
the engine was built half-precision, and near-duplicate frames skip inference
via a VMAF similarity guard with lazy FrameEval.

The JSON config file carries the same shape the original used; the runner
writes it next to the script.
"""

from __future__ import annotations

import json
import os
import platform
import tempfile
from pathlib import Path

TEMPLATE = '''\
# -*- coding: utf-8 -*-
import functools
import json
import os
import sys
from multiprocessing import cpu_count

import vapoursynth as vs
from vapoursynth import core

from utils.trt_precision import check_model_precision_trt

core.num_threads = max(1, cpu_count() // 2)

cfg = json.load(open(r"{config_path}", encoding="utf-8"))

plugin = os.path.join(os.getcwd(), "vstrt.dll")
core.std.LoadPlugin(path=plugin)

clip = core.lsmas.LWLibavSource(source=cfg["file"], cache=0)

def threading():
    return min(int(cfg["streams"]), cpu_count())

def skip_execute(n, upscaled, metric_thresh, f):
    ssim = f.props.get("float_ssim")
    if n == 0 or n == len(upscaled) - 1 or (ssim and ssim > metric_thresh):
        return upscaled
    return upscaled[n - 1]

if cfg["frameskip"]:
    offs1 = core.std.BlankClip(clip, length=1) + clip[:-1]
    offs1 = core.std.CopyFrameProps(offs1, clip)
    clip = core.vmaf.Metric(clip, offs1, 2)

if check_model_precision_trt(cfg["engine"]) == "float32":
    clip = vs.core.resize.Spline64(clip, format=vs.RGBS, matrix_in_s="709")
else:
    clip = vs.core.resize.Spline64(clip, format=vs.RGBH, matrix_in_s="709")

if cfg["tiling"]:
    upscaled = core.trt.Model(clip, engine_path=cfg["engine"],
                              num_streams=threading(),
                              tilesize=[int(cfg["tileHeight"]), int(cfg["tileWidth"])])
else:
    upscaled = core.trt.Model(clip, engine_path=cfg["engine"],
                              num_streams=threading())

if cfg["frameskip"]:
    partial = functools.partial(skip_execute, upscaled=upscaled, metric_thresh=0.999)
    upscaled = core.std.FrameEval(
        core.std.BlankClip(clip=upscaled, width=upscaled.width, height=upscaled.height),
        partial, prop_src=[clip])

if upscaled.height % 2 != 0:
    upscaled = core.std.AddBorders(upscaled, bottom=1)
if upscaled.width % 2 != 0:
    upscaled = core.std.AddBorders(upscaled, right=1)

out = vs.core.resize.Bicubic(upscaled, format=vs.YUV420P8, matrix_s="709")

print("enhancr output ready", file=sys.stderr)
out.set_output()
'''


def write_script(tmp_dir: Path, config: dict) -> Path:
    tmp_dir.mkdir(parents=True, exist_ok=True)
    config_path = tmp_dir / "config.json"
    config_path.write_text(json.dumps(config), encoding="utf-8")
    script_path = tmp_dir / "upscale_trt.py"
    script_path.write_text(TEMPLATE.format(config_path=config_path), encoding="utf-8")
    return script_path


def temp_dir() -> Path:
    sep = "\\" if platform.system() == "Windows" else "/"
    return Path(tempfile.gettempdir() + sep + "enhancr")
