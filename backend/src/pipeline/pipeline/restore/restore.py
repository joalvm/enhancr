"""Restoration chain template — the real-deal restore pass, one script that
composes independent, individually tuned modes:

1. deband    — neo-f3kdb on YUV444P16 (banded-gradient removal, anime classic)
2. temporal  — neo-mv motion-compensated Degrain1 (spatio-temporal denoise)
3. ML denoise— DPIR/DRUNet blind denoise with a per-frame sigma map, GPU engine
4. spatial   — neo-fft3d FFT-domain denoise (float RGB)
5. sharpen   — AMD CAS via akarin.Expr (contrast-adaptive, cross+diagonal soft
               min/max, negative peak weights — no unsharp halos)
6. grain     — AddGrain film grain re-introduction (8-bit-style strength)
7. faces     — YuNet detect → per-face CodeFormer restore → elliptical feathered
               paste (per-frame FrameEval, fixed engine instances per slot)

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

import numpy as np
import vapoursynth as vs
from vapoursynth import core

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

if cfg["faces"]["enabled"]:
    fc = cfg["faces"]
    core.std.LoadPlugin(path=fc["plugin"])
    infer = getattr(core, fc["namespace"]).Model
    # `base` must stay distinct from `work`: the callbacks below are closures
    # over it, so reassigning `work` here would make them fetch frames from
    # the very clip they are building — infinite recursion.
    base = to_rgb(work)  # the per-face paste composes on RGB planes
    W, H = base.width, base.height

    # detection: letterbox to 640, BGR 0-255 (OpenCV YuNet convention)
    fscale = min(640.0 / W, 640.0 / H)
    dw, dh = max(1, round(W * fscale)), max(1, round(H * fscale))
    det_in = src.resize.Bicubic(format=vs.RGBS, matrix_in_s="709", width=dw, height=dh)
    if dw < 640 or dh < 640:
        det_in = det_in.std.AddBorders(right=640 - dw, bottom=640 - dh)
    det_in = core.std.Expr([det_in], "x 255 *")
    det_in = core.std.ShufflePlanes([det_in, det_in, det_in], [2, 1, 0], vs.RGB)
    det = infer([det_in], engine_path=fc["detEngine"], num_streams=1)

    THR_SCORE = 0.6
    THR_NMS = 0.3
    EXPAND = 1.6
    FACE = 512
    MAX_FACES = max(1, min(int(fc["maxFaces"]), 8))
    OFF_CLS, OFF_OBJ, OFF_BBOX, OFF_KPS = 0, 8400, 16800, 50400
    STRIDES = (8, 16, 32)
    GRID_OFF = (0, 6400, 8000)
    BBOX_OFF = (0, 25600, 32000)
    KPS_OFF = (0, 64000, 80000)

    def decode_faces(buf):
        faces = []
        for i, st in enumerate(STRIDES):
            g = 640 // st
            n = g * g
            cls = np.clip(buf[OFF_CLS + GRID_OFF[i] : OFF_CLS + GRID_OFF[i] + n], 0.0, 1.0)
            obj = np.clip(buf[OFF_OBJ + GRID_OFF[i] : OFF_OBJ + GRID_OFF[i] + n], 0.0, 1.0)
            score = np.sqrt(cls * obj)
            keep = np.where(score > THR_SCORE)[0]
            if not keep.size:
                continue
            b = buf[OFF_BBOX + BBOX_OFF[i] : OFF_BBOX + BBOX_OFF[i] + 4 * n].reshape(n, 4)
            rr, cc = np.divmod(np.arange(n), g)
            cx = (cc + b[:, 0]) * st
            cy = (rr + b[:, 1]) * st
            w = np.exp(b[:, 2]) * st
            h = np.exp(b[:, 3]) * st
            for idx in keep:
                faces.append((cx[idx] - w[idx] / 2, cy[idx] - h[idx] / 2, w[idx], h[idx], float(score[idx])))
        faces.sort(key=lambda f: -f[4])
        kept = []
        for f in faces:
            x1, y1, w1, h1 = f[:4]
            ok = True
            for k in kept:
                x2, y2, w2, h2 = k[:4]
                ix = max(0.0, min(x1 + w1, x2 + w2) - max(x1, x2))
                iy = max(0.0, min(y1 + h1, y2 + h2) - max(y1, y2))
                inter = ix * iy
                if inter / (w1 * h1 + w2 * h2 - inter + 1e-9) > THR_NMS:
                    ok = False
                    break
            if ok:
                kept.append(f)
        return kept

    def detect_cb(n, f):
        fo = f.copy()
        faces = decode_faces(np.asarray(f[0]).reshape(-1))
        if faces:
            fo.props["_faces"] = np.ascontiguousarray(np.array(faces, dtype=np.float64).reshape(-1))
        return fo

    det_frames = core.std.ModifyFrame(det, det, detect_cb)

    proto = core.std.BlankClip(width=FACE, height=FACE, format=vs.RGBS, length=base.num_frames)

    def make_face_clip(slot):
        def cb(n, f):
            faces = f.props.get("_faces")
            faces = np.asarray(faces).reshape(-1, 5) if faces is not None else np.zeros((0, 5))
            if slot < len(faces):
                fx, fy, fw, fh, _sc = faces[slot]
                bx, by, bw, bh = fx / fscale, fy / fscale, fw / fscale, fh / fscale
                side = int(min(max(bw, bh) * EXPAND, W, H))
                cx, cy = bx + bw / 2, by + bh / 2
                x0 = max(0, min(int(cx - side / 2), W - side))
                y0 = max(0, min(int(cy - side / 2), H - side))
            else:
                side, x0, y0 = FACE, 0, 0  # dummy slot: compose ignores it
            sq = base.std.Trim(n, n).std.CropAbs(left=x0, top=y0, width=side, height=side)
            sq = sq.resize.Bicubic(format=vs.RGBS, width=FACE, height=FACE)
            return core.std.Expr([sq], "x 2 * 1 -")  # 0-1 -> -1..1 (CodeFormer)
        return core.std.FrameEval(proto, cb, [det_frames])

    patches = []
    for slot in range(MAX_FACES):
        out = infer([make_face_clip(slot)], engine_path=fc["faceEngine"], num_streams=1)
        patches.append(core.std.Expr([out], "x 1 + 2 / 0 max 1 min"))  # -1..1 -> 0-1
    strip = core.std.StackHorizontal(patches)

    def bilinear(patch, side):
        ys = np.linspace(0.0, FACE - 1, side)
        xs = np.linspace(0.0, FACE - 1, side)
        y0i = np.floor(ys).astype(np.int64)
        x0i = np.floor(xs).astype(np.int64)
        y1i = np.minimum(y0i + 1, FACE - 1)
        x1i = np.minimum(x0i + 1, FACE - 1)
        wy = (ys - y0i).astype(np.float32)
        wx = (xs - x0i).astype(np.float32)
        p00 = patch[np.ix_(y0i, x0i)]; p01 = patch[np.ix_(y0i, x1i)]
        p10 = patch[np.ix_(y1i, x0i)]; p11 = patch[np.ix_(y1i, x1i)]
        return (p00 * (1 - wy)[:, None] * (1 - wx)[None, :] + p01 * (1 - wy)[:, None] * wx[None, :]
                + p10 * wy[:, None] * (1 - wx)[None, :] + p11 * wy[:, None] * wx[None, :])

    def compose_cb(n, f):
        fo = base.get_frame(n).copy()
        fdet = det_frames.get_frame(n)
        faces = fdet.props.get("_faces")
        faces = np.asarray(faces).reshape(-1, 5) if faces is not None else np.zeros((0, 5))
        planes = [np.asarray(f[p]) for p in range(3)]
        for slot, (fx, fy, fw, fh, _sc) in enumerate(faces[:MAX_FACES]):
            bx, by, bw, bh = fx / fscale, fy / fscale, fw / fscale, fh / fscale
            side = int(min(max(bw, bh) * EXPAND, W, H))
            cx, cy = bx + bw / 2, by + bh / 2
            x0 = max(0, min(int(cx - side / 2), W - side))
            y0 = max(0, min(int(cy - side / 2), H - side))
            yy, xx = np.mgrid[0:side, 0:side]
            ddx = (xx - side / 2) / (side * 0.44)
            ddy = (yy - side / 2) / (side * 0.44)
            m = np.clip(1.0 - (np.sqrt(ddx * ddx + ddy * ddy) - 0.72) / 0.3, 0.0, 1.0).astype(np.float32)
            for p in range(3):
                patch = planes[p][:, slot * FACE:(slot + 1) * FACE]
                plane = np.asarray(fo[p])
                reg = plane[y0:y0 + side, x0:x0 + side]
                reg[...] = reg * (1.0 - m) + bilinear(patch, side) * m
        return fo

    work = core.std.ModifyFrame(base, strip, compose_cb)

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
