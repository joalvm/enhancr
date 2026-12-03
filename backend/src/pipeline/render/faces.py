"""Face detection (YuNet) and restoration (CodeFormer) for VapourSynth restore steps."""

from __future__ import annotations

from typing import Any

import numpy as np
import vapoursynth as vs
from color import Color, to_rgb
from inference import infer
from vapoursynth import core

DETECT_SIDE = 640
FACE_SIDE = 512
FACE_EXPAND = 1.6
DETECT_SCORE = 0.6
DETECT_OVERLAP = 0.3

_STRIDES = (8, 16, 32)
_ANCHORS = 6400 + 1600 + 400
_CLS, _OBJ, _BOX = 0, _ANCHORS, 2 * _ANCHORS
_GRID = (0, 6400, 8000)

FaceBox = tuple[float, float, float, float, float]


def restore_faces(
    config: dict[str, Any], work: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    max_faces = max(1, min(int(config["maxFaces"]), 8))
    fit, detections = _detect_faces(config["det"], color, source)
    scale = (work.width / (source.width * fit), work.height / (source.height * fit))
    strip = _restore_strip(config["face"], work, detections, (max_faces, scale))

    return _compose(work, strip, detections, (max_faces, scale))


def _detect_faces(
    det_cfg: dict[str, Any], color: Color, source: vs.VideoNode
) -> tuple[float, vs.VideoNode]:
    fit = min(DETECT_SIDE / source.width, DETECT_SIDE / source.height)
    detect_w = max(1, round(source.width * fit))
    detect_h = max(1, round(source.height * fit))
    detect_in = to_rgb(source, color).resize.Bicubic(width=detect_w, height=detect_h)

    if detect_w < DETECT_SIDE or detect_h < DETECT_SIDE:
        detect_in = detect_in.std.AddBorders(
            right=DETECT_SIDE - detect_w, bottom=DETECT_SIDE - detect_h
        )

    detect_in = core.std.Expr([detect_in], "x 255 *")
    detect_in = core.std.ShufflePlanes([detect_in, detect_in, detect_in], [2, 1, 0], vs.RGB)
    detected = infer([detect_in], det_cfg, 1, auto=False)

    def detect(n: int, f: vs.VideoFrame) -> vs.VideoFrame:
        del n
        out = f.copy()
        faces = _decode(np.asarray(f[0]).reshape(-1))
        if faces:
            out.props["_faces"] = np.ascontiguousarray(
                np.array(faces, dtype=np.float64).reshape(-1)
            )
        return out

    return fit, core.std.ModifyFrame(detected, detected, detect)


def _restore_strip(
    face_cfg: dict[str, Any],
    base: vs.VideoNode,
    detections: vs.VideoNode,
    params: tuple[int, tuple[float, float]],
) -> vs.VideoNode:
    max_faces, scale = params
    blank = core.std.BlankClip(
        width=FACE_SIDE, height=FACE_SIDE, format=vs.RGBS, length=base.num_frames
    )

    def slot_clip(slot: int) -> vs.VideoNode:
        def crop(n: int, f: vs.VideoFrame) -> vs.VideoNode:
            faces = _faces_of(f)
            if slot < len(faces):
                left, top, side = _square(faces[slot], scale, (base.width, base.height))
            else:
                left, top, side = 0, 0, min(FACE_SIDE, base.width, base.height)

            square = base.std.Trim(n, n).std.CropAbs(left=left, top=top, width=side, height=side)
            square = square.resize.Bicubic(width=FACE_SIDE, height=FACE_SIDE)
            return core.std.Expr([square], "x 2 * 1 -")

        return core.std.FrameEval(blank, crop, [detections])

    patches = [infer([slot_clip(slot)], face_cfg, 1, auto=False) for slot in range(max_faces)]
    patches = [core.std.Expr([patch], "x 1 + 2 / 0 max 1 min") for patch in patches]
    return core.std.StackHorizontal(patches)


def _compose(
    base: vs.VideoNode,
    strip: vs.VideoNode,
    detections: vs.VideoNode,
    params: tuple[int, tuple[float, float]],
) -> vs.VideoNode:
    max_faces, scale = params

    def paste(n: int, f: vs.VideoFrame) -> vs.VideoFrame:
        out = base.get_frame(n).copy()
        planes = [np.asarray(f[plane]) for plane in range(3)]
        for slot, face in enumerate(_faces_of(detections.get_frame(n))[:max_faces]):
            left, top, side = _square(face, scale, (base.width, base.height))
            mask = _feather(side)
            rows = np.arange(side)
            cols = np.arange(side)
            for plane in range(3):
                patch = _bilinear(planes[plane][:, slot * FACE_SIDE : (slot + 1) * FACE_SIDE], side)
                target = np.asarray(out[plane])
                region = target[top + rows[:, None], left + cols[None, :]]
                target[top + rows[:, None], left + cols[None, :]] = (
                    region * (1.0 - mask) + patch * mask
                )
        return out

    return core.std.ModifyFrame(base, strip, paste)


def _decode(buffer: np.ndarray[Any, Any]) -> list[FaceBox]:
    """(x, y, w, h, score) boxes above threshold, best first, with overlaps removed."""
    candidates: list[FaceBox] = []

    for level, stride in enumerate(_STRIDES):
        grid = DETECT_SIDE // stride
        cells = grid * grid
        offset = _GRID[level]
        cls = np.clip(buffer[_CLS + offset : _CLS + offset + cells], 0.0, 1.0)
        obj = np.clip(buffer[_OBJ + offset : _OBJ + offset + cells], 0.0, 1.0)
        score = np.sqrt(cls * obj)
        kept = np.where(score > DETECT_SCORE)[0]
        box = buffer[_BOX + 4 * offset : _BOX + 4 * (offset + cells)].reshape(cells, 4)
        rows, cols = np.divmod(np.arange(cells), grid)

        for index in kept:
            candidates.append(
                (
                    float((cols[index] + box[index, 0]) * stride),
                    float((rows[index] + box[index, 1]) * stride),
                    float(np.exp(box[index, 2]) * stride),
                    float(np.exp(box[index, 3]) * stride),
                    float(score[index]),
                )
            )

    candidates.sort(key=lambda face: -face[4])
    chosen: list[FaceBox] = []
    for face in candidates:
        if all(_overlap_ratio(face, other) <= DETECT_OVERLAP for other in chosen):
            chosen.append(face)

    return chosen


def _overlap_ratio(a: FaceBox, b: FaceBox) -> float:
    width = max(0.0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]))
    height = max(0.0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    shared = width * height
    return shared / (a[2] * a[3] + b[2] * b[3] - shared + 1e-9)


def _faces_of(frame: vs.VideoFrame) -> list[FaceBox]:
    stored = frame.props.get("_faces")
    if stored is None:
        return []

    return [
        (float(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]))
        for r in np.asarray(stored).reshape(-1, 5)
    ]


def _square(
    face: FaceBox, scale: tuple[float, float], bounds: tuple[int, int]
) -> tuple[int, int, int]:
    """Top-left corner and side of the crop around a detected face, always inside bounds."""
    to_x, to_y = scale
    width, height = bounds
    center_x = (face[0] + face[2] / 2) * to_x
    center_y = (face[1] + face[3] / 2) * to_y
    side = max(16, int(min(max(face[2] * to_x, face[3] * to_y) * FACE_EXPAND, width, height)))
    left = max(0, min(int(center_x - side / 2), width - side))
    top = max(0, min(int(center_y - side / 2), height - side))
    return left, top, side


def _feather(side: int) -> np.ndarray[Any, Any]:
    rows, cols = np.mgrid[0:side, 0:side]
    dx = (cols - side / 2) / (side * 0.44)
    dy = (rows - side / 2) / (side * 0.44)
    return np.clip(1.0 - (np.sqrt(dx * dx + dy * dy) - 0.72) / 0.3, 0.0, 1.0).astype(np.float32)


def _bilinear(patch: np.ndarray[Any, Any], side: int) -> np.ndarray[Any, Any]:
    rows = np.linspace(0.0, patch.shape[0] - 1, side)
    cols = np.linspace(0.0, patch.shape[1] - 1, side)
    row0 = np.floor(rows).astype(np.int64)
    col0 = np.floor(cols).astype(np.int64)
    row1 = np.minimum(row0 + 1, patch.shape[0] - 1)
    col1 = np.minimum(col0 + 1, patch.shape[1] - 1)
    w_rows = (rows - row0).astype(np.float32)[:, None]
    w_cols = (cols - col0).astype(np.float32)[None, :]

    top = patch[np.ix_(row0, col0)] * (1 - w_cols) + patch[np.ix_(row0, col1)] * w_cols
    bottom = patch[np.ix_(row1, col0)] * (1 - w_cols) + patch[np.ix_(row1, col1)] * w_cols
    return top * (1 - w_rows) + bottom * w_rows
