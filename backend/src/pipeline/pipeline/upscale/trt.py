"""Super-resolution script template — adapted from the original enhancr
`cugan_trt.py`, kept in spirit: LWLibavSource reads the video directly,
vs-mlrt infers with optional tiling, and the encode stage consumes the clip
through VSPipe as y4m. Works against every vs-mlrt backend: TensorRT/TRT-RTX
engines (`trt`) or ONNX runtimes (`ov` DirectML, `ort`, `ncnn`) so a
user-dropped ONNX file runs with zero compilation. The ONNX plugins detect
the network's scale on their own; TensorRT engines carry it in the engine.

The JSON config file carries every path and switch; the runner writes it next
to the script.
"""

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

half = bool(cfg.get("fp16", False))
clip = core.resize.Spline64(
    clip, format=vs.RGBH if half else vs.RGBS, matrix_in_s="709")

infer = getattr(core, cfg["namespace"]).Model
call = {"tilesize": [int(cfg["tileHeight"]), int(cfg["tileWidth"])]} \\
    if cfg.get("tiling") else {}
if cfg["namespace"] == "trt":
    call["engine_path"] = cfg["model"]
    call["scale"] = float(cfg.get("scale", 4))
    call["num_streams"] = min(int(cfg.get("streams", 4)), cpu_count())
else:
    call["network_path"] = cfg["model"]

upscaled = infer(clip, **call)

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
    script_path = tmp_dir / "upscale.py"
    # .replace, not .format — the template contains dict literals that a
    # format pass would try to expand.
    script_path.write_text(TEMPLATE.replace("{config_path}", str(config_path)), encoding="utf-8")
    return script_path


def temp_dir() -> Path:
    sep = "\\" if platform.system() == "Windows" else "/"
    return Path(tempfile.gettempdir() + sep + "enhancr")
