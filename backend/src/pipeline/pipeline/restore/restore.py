"""Restoration chain template — the real-deal restore pass, one script that
composes independent, individually tuned modes:

1. deband    — neo-f3kdb on YUV444P16 (banded-gradient removal, anime classic)
2. temporal  — neo-mv motion-compensated Degrain1 (spatio-temporal denoise)
3. ML denoise— DPIR/DRUNet blind denoise with a per-frame sigma map, GPU engine
4. spatial   — neo-fft3d FFT-domain denoise (float RGB)
5. sharpen   — AMD CAS via akarin.Expr (contrast-adaptive, cross+diagonal soft
               min/max, negative peak weights — no unsharp halos)
6. grain     — AddGrain film grain re-introduction (8-bit-style strength)

Each mode converts to the format its filter wants and hands back RGBS; the
script always ends in YUV420P8 for the encoder. Disabled modes cost nothing
beyond their one-time plugin load."""

from __future__ import annotations

import json
import platform
import tempfile
from pathlib import Path

# AMD FidelityFX CAS per-plane core: soft min/max over the cross plus
# diagonals, amplitude shaping, negative peak weights. The generated script
# substitutes {peak} at execution time from the user's strength slider.
_CAS_EXPR = """\
x[-1,-1]:c a! x[0,-1]:c b! x[1,-1]:c c! x[-1,0]:c d! x e! x[1,0]:c f! x[-1,1]:c g! x[0,1]:c h! x[1,1]:c i!
d@ f@ min e@ min b@ min h@ min mn1! mn1@ a@ min c@ min g@ min i@ min mn2! mn1@ mn2@ + mn!
d@ f@ max e@ max b@ max h@ max mx1! mx1@ a@ max c@ max g@ max i@ max mx2! mx1@ mx2@ + mx!
mn@ 2 mx@ - min mx@ / 0 max 1 min sqrt {peak} * w! 1 4 w@ * 1 + / rw!
w@ b@ * w@ d@ * + w@ f@ * + w@ h@ * + e@ + rw@ * 0 max 1 min"""

TEMPLATE = '''\
# -*- coding: utf-8 -*-
import ctypes
import json
import sys
from multiprocessing import cpu_count

import vapoursynth as vs
from vapoursynth import core

core.num_threads = max(1, cpu_count() // 2)

with open(r"{config_path}", encoding="utf-8") as config_file:
    cfg = json.load(config_file)

plugins = cfg["plugins"]

if plugins.get("fftw"):
    ctypes.WinDLL(plugins["fftw"])  # neo-fft3d resolves this by name

for name in ("f3kdb", "mv", "fft3d", "akarin", "grain"):
    if plugins.get(name):
        core.std.LoadPlugin(path=plugins[name])

core.std.LoadPlugin(path=cfg["lsmas"])
src = core.lsmas.LWLibavSource(source=cfg["file"], cache=0)

def to_rgb(clip):
    if clip.format.color_family == vs.RGB:
        return clip
    return clip.resize.Bicubic(format=vs.RGBS, matrix_in_s="709")

def to_yuv(clip, fmt):
    kwargs = {"matrix_s": "709"} if clip.format.color_family == vs.RGB else {}
    return clip.resize.Bicubic(format=fmt, **kwargs)

work = src

if cfg["deband"]["enabled"]:
    d = cfg["deband"]
    y16 = core.neo_f3kdb.Deband(
        to_yuv(work, vs.YUV444P16),
        range=int(d["range"]), y=int(d["y"]), cb=int(d["cb"]), cr=int(d["cr"]),
        grainy=0, grainc=0, scale=True)
    work = to_rgb(y16)

if cfg["temporal"]["enabled"]:
    t = cfg["temporal"]
    block = int(t["blockSize"])
    yuv = to_yuv(work, vs.YUV420P8)
    sup = core.neo_mv.Super(yuv, blksize=block, overlap=max(2, block // 4), pad=32, pel=1)
    vectors = core.neo_mv.AnalyseMany(sup, radius=1)
    work = to_rgb(core.neo_mv.Degrain1(yuv, sup, vectors, thsad=int(t["thsad"])))

if cfg["denoise"]["enabled"]:
    d = cfg["denoise"]
    # DRUNet downsamples x8 — pad to its grid, restore size afterwards.
    pad_h = (8 - work.height % 8) % 8
    pad_w = (8 - work.width % 8) % 8
    if pad_h:
        work = work.std.AddBorders(bottom=pad_h)
    if pad_w:
        work = work.std.AddBorders(right=pad_w)
    sigma_map = work.std.BlankClip(format=vs.GRAYS, color=float(d["sigma"]) / 255.0)
    core.std.LoadPlugin(path=d["plugin"])
    infer = getattr(core, d["namespace"]).Model
    inputs = [work, sigma_map]
    if d["namespace"].startswith("trt"):
        work = infer(inputs, engine_path=d["model"], num_streams=min(int(d["streams"]), cpu_count()))
    else:
        work = infer(inputs, network_path=d["model"])
    if pad_h or pad_w:
        work = work.std.Crop(bottom=pad_h, right=pad_w)

if cfg["spatial"]["enabled"]:
    s = cfg["spatial"]
    block = int(s["blockSize"])
    work = core.neo_fft3d.FFT3D(work, sigma=float(s["sigma"]), bw=block, bh=block, bt=3)

if cfg["sharpen"]["enabled"]:
    strength = min(max(float(cfg["sharpen"]["strength"]), 0.0), 1.0)
    peak = -1.0 / (8.0 - 3.0 * strength)
    cas_expr = __CAS_EXPR__.replace("{peak}", f"{peak:.6f}")
    work = core.akarin.Expr(work, cas_expr)

if cfg["grain"]["enabled"]:
    g = cfg["grain"]
    var = (float(g["strength"]) / 255.0) ** 2
    work = core.grain.Add(work, var=var, seed=int(g["seed"]))

work = work.resize.Bicubic(format=vs.YUV420P8, matrix_s="709")

print("enhancr output ready", file=sys.stderr)
work.set_output()
'''


def write_script(tmp_dir: Path, config: dict) -> Path:
    tmp_dir.mkdir(parents=True, exist_ok=True)
    config_path = tmp_dir / "restore-config.json"
    config_path.write_text(json.dumps(config), encoding="utf-8")

    script = TEMPLATE.replace("__CAS_EXPR__", json.dumps(_CAS_EXPR)).replace(
        "{config_path}", str(config_path))
    script_path = tmp_dir / "restore.py"
    script_path.write_text(script, encoding="utf-8")
    return script_path


def temp_dir() -> Path:
    sep = "\\" if platform.system() == "Windows" else "/"
    return Path(tempfile.gettempdir() + sep + "enhancr")
