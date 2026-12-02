"""Restoration — independent, individually tuned modes composed in a fixed, format-aware order.

1. deband    — neo-f3kdb on YUV444P16 (banded-gradient removal, anime classic)
2. temporal  — neo-mv motion-compensated Degrain1 (spatio-temporal denoise)
3. ML denoise— DPIR/DRUNet blind denoise with a per-frame sigma map, GPU engine
4. spatial   — neo-fft3d FFT-domain denoise (float RGB)
5. sharpen   — AMD CAS via akarin.Expr (contrast-adaptive, no unsharp halos)
6. grain     — AddGrain film grain re-introduction
7. faces     — YuNet detect → per-face CodeFormer restore → elliptical feathered paste

Every mode starts from RGB whatever came before it, so each one works alone
and in any combination. Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import vapoursynth as vs
from vapoursynth import core

from color import Color, to_rgb, to_yuv
from inference import infer, load_plugin, pad, unpad

# AMD FidelityFX CAS per plane: soft min/max over the cross plus diagonals,
# amplitude shaping, negative peak weights. {peak} comes from the strength.
_CAS = """\
x[-1,-1]:c a! x[0,-1]:c b! x[1,-1]:c c! x[-1,0]:c d! x e! x[1,0]:c f! x[-1,1]:c g! x[0,1]:c h! x[1,1]:c i!
d@ f@ min e@ min b@ min h@ min mn1! mn1@ a@ min c@ min g@ min i@ min mn2! mn1@ mn2@ + mn!
d@ f@ max e@ max b@ max h@ max mx1! mx1@ a@ max c@ max g@ max i@ max mx2! mx1@ mx2@ + mx!
mn@ 2 mx@ - min mx@ / 0 max 1 min sqrt {peak} * w! 1 4 w@ * 1 + / rw!
w@ b@ * w@ d@ * + w@ f@ * + w@ h@ * + e@ + rw@ * 0 max 1 min"""

DETECT_SIDE = 640  # YuNet's input; the frame is letterboxed into it
FACE_SIDE = 512  # CodeFormer's input; also the unit the engine slots are built on
FACE_EXPAND = 1.6  # crop side around a face, in face-box units
DETECT_SCORE = 0.6
DETECT_OVERLAP = 0.3

# YuNet's twelve outputs arrive fused in one buffer, per stride, in this order.
_STRIDES = (8, 16, 32)
_ANCHORS = 6400 + 1600 + 400
_CLS, _OBJ, _BOX = 0, _ANCHORS, 2 * _ANCHORS
_GRID = (0, 6400, 8000)


def apply(step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode) -> vs.VideoNode:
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
        # AddGrain takes a variance on the 8-bit scale whatever the clip's format
        # (it scales by depth itself), so `strength` is a plain 8-bit sigma.
        work = core.grain.Add(
            work,
            var=float(grain["strength"]) ** 2,
            seed=int(grain["seed"]),
        )

    if step["faces"]["enabled"]:
        work = _faces(step["faces"], work, color, source)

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
    # DRUNet concatenates a sigma map to the frame: same size, one gray plane.
    padded, right, bottom = pad(work)
    sigma = padded.std.BlankClip(format=vs.GRAYS, color=float(config["sigma"]) / 255.0)
    restored = infer([padded, sigma], config["inference"], config["streams"])

    return unpad(restored, right, bottom, padded.width, padded.height)


def _sharpen(config: dict[str, Any], work: vs.VideoNode) -> vs.VideoNode:
    strength = min(max(float(config["strength"]), 0.0), 1.0)
    peak = -1.0 / (8.0 - 3.0 * strength)

    return core.akarin.Expr(work, _CAS.replace("{peak}", f"{peak:.6f}"))


def _faces(config: dict[str, Any], work: vs.VideoNode, color: Color, source: vs.VideoNode) -> vs.VideoNode:
    max_faces = max(1, min(int(config["maxFaces"]), 8))

    # Detection reads the untouched source — cheaper than the processed frame,
    # and the same faces either way.
    fit = min(DETECT_SIDE / source.width, DETECT_SIDE / source.height)
    detect_width = max(1, round(source.width * fit))
    detect_height = max(1, round(source.height * fit))
    detect_in = to_rgb(source, color).resize.Bicubic(width=detect_width, height=detect_height)

    if detect_width < DETECT_SIDE or detect_height < DETECT_SIDE:
        detect_in = detect_in.std.AddBorders(
            right=DETECT_SIDE - detect_width,
            bottom=DETECT_SIDE - detect_height,
        )

    # OpenCV's YuNet convention: BGR at 0-255.
    detect_in = core.std.Expr([detect_in], "x 255 *")
    detect_in = core.std.ShufflePlanes([detect_in, detect_in, detect_in], [2, 1, 0], vs.RGB)
    detected = infer([detect_in], config["det"], 1, auto=False)

    def detect(n, f):
        # VSPipe calls callbacks by keyword: the parameters must be named n and f.
        out = f.copy()
        faces = _decode(np.asarray(f[0]).reshape(-1))
        if faces:
            out.props["_faces"] = np.ascontiguousarray(np.array(faces, dtype=np.float64).reshape(-1))

        return out

    detections = core.std.ModifyFrame(detected, detected, detect)

    # `base` must stay distinct from the clip being built: the callbacks below
    # close over it, so reading the output clip from inside them never ends.
    base = work
    to_work_x = base.width / (source.width * fit)
    to_work_y = base.height / (source.height * fit)
    blank = core.std.BlankClip(width=FACE_SIDE, height=FACE_SIDE, format=vs.RGBS, length=base.num_frames)

    def face_slot(slot: int) -> vs.VideoNode:
        def crop(n, f):
            faces = _faces_of(f)
            if slot < len(faces):
                left, top, side = _square(faces[slot], to_work_x, to_work_y, base.width, base.height)
            else:
                # An unused slot still feeds the engine: any crop that fits the frame.
                left, top, side = 0, 0, min(FACE_SIDE, base.width, base.height)

            square = base.std.Trim(n, n).std.CropAbs(left=left, top=top, width=side, height=side)
            square = square.resize.Bicubic(width=FACE_SIDE, height=FACE_SIDE)

            return core.std.Expr([square], "x 2 * 1 -")  # 0-1 -> -1..1 (CodeFormer)

        return core.std.FrameEval(blank, crop, [detections])

    patches = [infer([face_slot(slot)], config["face"], 1, auto=False) for slot in range(max_faces)]
    patches = [core.std.Expr([patch], "x 1 + 2 / 0 max 1 min") for patch in patches]  # -1..1 -> 0-1
    strip = core.std.StackHorizontal(patches)

    def compose(n, f):
        out = base.get_frame(n).copy()
        planes = [np.asarray(f[plane]) for plane in range(3)]

        for slot, face in enumerate(_faces_of(detections.get_frame(n))[:max_faces]):
            left, top, side = _square(face, to_work_x, to_work_y, base.width, base.height)
            mask = _feather(side)
            rows = np.arange(side)
            columns = np.arange(side)

            for plane in range(3):
                patch = _bilinear(planes[plane][:, slot * FACE_SIDE:(slot + 1) * FACE_SIDE], side)
                target = np.asarray(out[plane])
                target[top + rows[:, None], left + columns[None, :]] = (
                    target[top + rows[:, None], left + columns[None, :]] * (1.0 - mask) + patch * mask
                )

        return out

    return core.std.ModifyFrame(base, strip, compose)


def _decode(buffer: np.ndarray) -> list[tuple[float, float, float, float, float]]:
    """(x, y, width, height, score) boxes above the score threshold, best first, overlaps removed."""
    candidates: list[tuple[float, float, float, float, float]] = []

    for level, stride in enumerate(_STRIDES):
        grid = DETECT_SIDE // stride
        cells = grid * grid
        offset = _GRID[level]
        cls = np.clip(buffer[_CLS + offset : _CLS + offset + cells], 0.0, 1.0)
        obj = np.clip(buffer[_OBJ + offset : _OBJ + offset + cells], 0.0, 1.0)
        score = np.sqrt(cls * obj)
        kept = np.where(score > DETECT_SCORE)[0]
        box = buffer[_BOX + 4 * offset : _BOX + 4 * (offset + cells)].reshape(cells, 4)
        rows, columns = np.divmod(np.arange(cells), grid)

        for index in kept:
            candidates.append(
                (
                    (columns[index] + box[index, 0]) * stride,
                    (rows[index] + box[index, 1]) * stride,
                    np.exp(box[index, 2]) * stride,
                    np.exp(box[index, 3]) * stride,
                    float(score[index]),
                )
            )

    candidates.sort(key=lambda face: -face[4])

    chosen: list[tuple[float, float, float, float, float]] = []
    for face in candidates:
        if all(_overlap_ratio(face, other) <= DETECT_OVERLAP for other in chosen):
            chosen.append(face)

    return chosen


def _overlap_ratio(a: tuple[float, ...], b: tuple[float, ...]) -> float:
    width = max(0.0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]))
    height = max(0.0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    shared = width * height

    return shared / (a[2] * a[3] + b[2] * b[3] - shared + 1e-9)


def _faces_of(frame: vs.VideoFrame) -> list[tuple[float, float, float, float, float]]:
    stored = frame.props.get("_faces")
    if stored is None:
        return []

    return [tuple(face) for face in np.asarray(stored).reshape(-1, 5)]


def _square(
    face: tuple[float, ...], to_x: float, to_y: float, width: int, height: int
) -> tuple[int, int, int]:
    """Top-left corner and side of the crop around a detected face, always inside the frame."""
    center_x = (face[0] + face[2] / 2) * to_x
    center_y = (face[1] + face[3] / 2) * to_y
    side = max(16, int(min(max(face[2] * to_x, face[3] * to_y) * FACE_EXPAND, width, height)))
    left = max(0, min(int(center_x - side / 2), width - side))
    top = max(0, min(int(center_y - side / 2), height - side))

    return left, top, side


def _feather(side: int) -> np.ndarray:
    """Elliptical mask that fades out at the crop's edge, so the paste leaves no border."""
    rows, columns = np.mgrid[0:side, 0:side]
    dx = (columns - side / 2) / (side * 0.44)
    dy = (rows - side / 2) / (side * 0.44)

    return np.clip(1.0 - (np.sqrt(dx * dx + dy * dy) - 0.72) / 0.3, 0.0, 1.0).astype(np.float32)


def _bilinear(patch: np.ndarray, side: int) -> np.ndarray:
    rows = np.linspace(0.0, patch.shape[0] - 1, side)
    columns = np.linspace(0.0, patch.shape[1] - 1, side)
    row0 = np.floor(rows).astype(np.int64)
    column0 = np.floor(columns).astype(np.int64)
    row1 = np.minimum(row0 + 1, patch.shape[0] - 1)
    column1 = np.minimum(column0 + 1, patch.shape[1] - 1)
    weight_rows = (rows - row0).astype(np.float32)[:, None]
    weight_columns = (columns - column0).astype(np.float32)[None, :]

    top = patch[np.ix_(row0, column0)] * (1 - weight_columns) + patch[np.ix_(row0, column1)] * weight_columns
    bottom = patch[np.ix_(row1, column0)] * (1 - weight_columns) + patch[np.ix_(row1, column1)] * weight_columns

    return top * (1 - weight_rows) + bottom * weight_rows
