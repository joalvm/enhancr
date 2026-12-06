"""Restoration — independent, individually tuned modes composed in a fixed, format-aware order.

Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

from typing import Any

import vapoursynth as vs
from color import Color, to_rgb, to_yuv
from faces import restore_faces
from inference import infer, load_plugin, pad, unpad
from stream_fit import MB_PER_MEGAPIXEL
from vapoursynth import core

# AMD FidelityFX CAS per plane: soft min/max over cross + diagonals.
_CAS = (
    "x[-1,-1]:c a! x[0,-1]:c b! x[1,-1]:c c! x[-1,0]:c d! x e! "
    "x[1,0]:c f! x[-1,1]:c g! x[0,1]:c h! x[1,1]:c i!\n"
    "d@ f@ min e@ min b@ min h@ min mn1! mn1@ a@ min c@ min g@ min i@ min mn2! mn1@ mn2@ + mn!\n"
    "d@ f@ max e@ max b@ max h@ max mx1! mx1@ a@ max c@ max g@ max i@ max mx2! mx1@ mx2@ + mx!\n"
    "mn@ 2 mx@ - min mx@ / 0 max 1 min sqrt {peak} * w! 1 4 w@ * 1 + / rw!\n"
    "w@ b@ * w@ d@ * + w@ f@ * + w@ h@ * + e@ + rw@ * 0 max 1 min"
)


def apply(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    work = to_rgb(clip, color)

    for path in step["plugins"].values():
        load_plugin(path)

    if step["deband"]["enabled"]:
        work = _deband(step["deband"], work, color)

    if step["temporal"]["enabled"]:
        work = _temporal(step["temporal"], work, color)

    if step["denoise"]["enabled"]:
        work = _denoise(step["denoise"], work)

    if step["spatial"]["enabled"]:
        spatial = step["spatial"]
        block = int(spatial["blockSize"])
        work = core.neo_fft3d.FFT3D(work, sigma=float(spatial["sigma"]), bw=block, bh=block, bt=3)

    if step["sharpen"]["enabled"]:
        work = _sharpen(step["sharpen"], work)

    if step["grain"]["enabled"]:
        grain = step["grain"]
        work = core.grain.Add(work, var=float(grain["strength"]) ** 2, seed=int(grain["seed"]))

    if step["faces"]["enabled"]:
        work = restore_faces(step["faces"], work, color, source)

    return work


def _deband(config: dict[str, Any], work: vs.VideoNode, color: Color) -> vs.VideoNode:
    restored = core.neo_f3kdb.Deband(
        to_yuv(work, vs.YUV444P16, color),
        range=int(config["range"]),
        y=int(config["y"]),
        cb=int(config["cb"]),
        cr=int(config["cr"]),
        grainy=0,
        grainc=0,
        scale=True,
    )
    return to_rgb(restored, color)


def _temporal(config: dict[str, Any], work: vs.VideoNode, color: Color) -> vs.VideoNode:
    block = int(config["blockSize"])
    yuv = to_yuv(work, vs.YUV420P8, color)
    enlarged = core.neo_mv.Super(yuv, blksize=block, overlap=max(2, block // 4), pad=32, pel=1)
    vectors = core.neo_mv.AnalyseMany(enlarged, radius=1)
    return to_rgb(core.neo_mv.Degrain1(yuv, enlarged, vectors, thsad=int(config["thsad"])), color)


def _denoise(config: dict[str, Any], work: vs.VideoNode) -> vs.VideoNode:
    padded, right, bottom = pad(work)
    sigma = padded.std.BlankClip(format=vs.GRAYS, color=float(config["sigma"]) / 255.0)
    restored = infer(
        [padded, sigma],
        config["inference"],
        config["streams"],
        cost=MB_PER_MEGAPIXEL["denoise"],
    )
    return unpad(restored, right, bottom, (padded.width, padded.height))


def _sharpen(config: dict[str, Any], work: vs.VideoNode) -> vs.VideoNode:
    strength = min(max(float(config["strength"]), 0.0), 1.0)
    peak = -1.0 / (8.0 - 3.0 * strength)
    return core.akarin.Expr(work, _CAS.replace("{peak}", f"{peak:.6f}"))
