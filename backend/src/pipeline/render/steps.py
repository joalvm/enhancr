"""The processing steps: each one takes a clip of any size and format and hands its output to the next.

Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

import json
import sys
from collections.abc import Callable
from typing import Any

import numpy as np
import vapoursynth as vs
from vapoursynth import core

import restore
from color import Color, to_rgb, to_yuv
from inference import infer, pad, unpad, writable_plane

Step = Callable[[dict[str, Any], vs.VideoNode, Color, vs.VideoNode], vs.VideoNode]


def load(plan: dict[str, Any]) -> vs.VideoNode:
    """The source video as VapourSynth sees it — no frame ever touches the disk."""
    core.std.LoadPlugin(path=plan["plugins"]["lsmas"])
    source = core.lsmas.LWLibavSource(source=plan["source"], cache=0)

    if source.num_frames == 0:
        raise ValueError(f"{plan['source']} has no frames")

    return source


def apply(step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode) -> vs.VideoNode:
    step_filter = _STEPS.get(step["kind"])
    if step_filter is None:
        raise ValueError(f"Unsupported step kind: {step['kind']}")

    return step_filter(step, clip, color, source)


def finish(clip: vs.VideoNode, source: vs.VideoNode, color: Color) -> vs.VideoNode:
    """Brings the chain's output to the source's own format family.

    A 10-bit 4:2:2 file comes out 10-bit 4:2:2; only what the encoder pipe
    cannot carry changes (greyscale and RGB become 4:2:0 and 4:4:4 YUV)."""
    output_format = _output_format(source)

    if output_format.subsampling_w and clip.width % 2:
        clip = clip.std.AddBorders(right=1)

    if output_format.subsampling_h and clip.height % 2:
        clip = clip.std.AddBorders(bottom=1)

    return to_yuv(clip, output_format.id, color)


def announce(clip: vs.VideoNode, source: vs.VideoNode, color: Color) -> None:
    """Tells the backend what it is about to receive, before the first frame.

    One JSON line on stderr: the frame count drives progress, and the format,
    frame rate and color tags tell the encoder what it is writing."""
    tags = source.get_frame(0).props
    sys.stderr.write(
        "enhancr:"
        + json.dumps(
            {
                "frames": clip.num_frames,
                "width": clip.width,
                "height": clip.height,
                "fpsNum": clip.fps_num,
                "fpsDen": clip.fps_den,
                "format": clip.format.name,
                "matrix": color.matrix,
                "transfer": tags.get("_Transfer"),
                "primaries": tags.get("_Primaries"),
                "range": tags.get("_ColorRange"),
            }
        )
        + "\n"
    )
    sys.stderr.flush()


def _upscale(step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode) -> vs.VideoNode:
    inference = step["inference"]
    padded, right, bottom = pad(to_rgb(clip, color))
    fixed = inference.get("fixed")

    if fixed and [padded.height, padded.width] != fixed:
        raise ValueError(
            f"Model '{step['model']}' only accepts {fixed[1]}×{fixed[0]} input, "
            f"so it cannot process a {clip.width}×{clip.height} frame"
        )

    out = infer(
        [padded],
        inference,
        step["streams"],
        scale=inference.get("scale") or 1,
        requested=step.get("tile"),
    )

    return unpad(out, right, bottom, padded.width, padded.height)


def _interpolate(step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode) -> vs.VideoNode:
    multi = int(step["multiplier"])

    if step["sceneDetection"]:
        core.std.LoadPlugin(path=step["misc"])
        # Scene cuts live in the TIMEPOINT, not in a clip switch: RIFE at
        # timepoint 0 returns the held source frame exactly, so a 0 across a
        # cut replaces the garbage blend.
        clip = core.misc.SCDetect(clip=clip, threshold=float(step["sceneThreshold"]))

    source, right, bottom = pad(to_rgb(clip, color))
    # One model call per in-between frame: every input, the constant ones
    # included, must carry as many frames as there are calls.
    calls = source.num_frames * (multi - 1)
    initial = core.std.Interleave([source] * (multi - 1))
    terminal = source.std.DuplicateFrames(frames=source.num_frames - 1).std.Trim(first=1)
    terminal = core.std.Interleave([terminal] * (multi - 1))

    if step["sceneDetection"]:
        # The carrier keeps SCDetect's props; Interleave of (multi - 1) copies
        # maps output frame k to source frame k // (multi - 1), like `initial`.
        carrier = core.std.Interleave(
            [source.std.ShufflePlanes(planes=[0], colorfamily=vs.GRAY)] * (multi - 1)
        )
        timepoint = core.std.ModifyFrame(carrier, carrier, _timepoint_writer(multi))
    else:
        timepoint = core.std.Interleave(
            [
                source.std.BlankClip(format=vs.GRAYS, color=index / multi, length=1)
                for index in range(1, multi)
            ]
        ).std.Loop(source.num_frames)

    # vsmlrt.get_rife_input(): a normalized meshgrid per axis and its multiplier.
    inputs = [
        initial,
        terminal,
        timepoint,
        _meshgrid(source, np.linspace(-1.0, 1.0, source.width, dtype=np.float32)[None, :], calls),
        _meshgrid(source, np.linspace(-1.0, 1.0, source.height, dtype=np.float32)[:, None], calls),
        source.std.BlankClip(format=vs.GRAYS, color=2 / (source.width - 1), length=calls),
        source.std.BlankClip(format=vs.GRAYS, color=2 / (source.height - 1), length=calls),
    ]

    # Interpolation must see whole frames: motion does not stop at a tile border.
    output = infer(inputs, step["inference"], step["streams"], auto=False)

    # Per source frame i: [source[i], output[(multi-1)*i + k] for each k] — the
    # in-between frames in temporal order, for any multiplier. SelectEvery
    # requires cycle ≥ 2, so 2x keeps the direct two-clip interleave.
    if multi == 2:
        out = core.std.Interleave([source, output])
    else:
        between = [output.std.SelectEvery(multi - 1, index) for index in range(multi - 1)]
        out = core.std.Interleave([source] + between)

    return unpad(out, right, bottom, source.width, source.height)


def _timepoint_writer(multi: int) -> Callable[[int, vs.VideoFrame], vs.VideoFrame]:
    def write(n, f):
        # VSPipe calls callbacks by keyword: the parameters must be named n and f.
        out = f.copy()
        held = f.props.get("_SceneChangeNext")
        writable_plane(out, 0)[...] = 0.0 if held else (n % (multi - 1) + 1) / multi
        return out

    return write


def _meshgrid(clip: vs.VideoNode, values: np.ndarray, length: int) -> vs.VideoNode:
    """A one-frame GRAYS clip holding `values`, repeated to `length` frames."""
    blank = clip.std.BlankClip(format=vs.GRAYS, length=1)

    def fill(n, f):
        out = f.copy()
        writable_plane(out, 0)[...] = values
        return out

    return core.std.ModifyFrame(blank, blank, fill).std.Loop(length)


def _output_format(source: vs.VideoNode) -> vs.VideoFormat:
    layout = source.format
    subsampling = {(0, 0): "YUV444", (1, 0): "YUV422", (1, 1): "YUV420"}.get(
        (layout.subsampling_w, layout.subsampling_h),
        "YUV420",
    )

    if layout.color_family == vs.YUV:
        name = subsampling
        depth = _y4m_depth(layout.bits_per_sample)
    elif layout.color_family == vs.GRAY:
        name = "YUV420"
        depth = _y4m_depth(layout.bits_per_sample)
    else:
        # The y4m pipe cannot carry RGB — 4:4:4 keeps every pixel of it.
        name = "YUV444"
        depth = 16 if layout.bits_per_sample > 8 else 8

    # `vs.YUV…P…` is a preset; the core turns it into the format clips carry.
    return core.get_video_format(getattr(vs, f"{name}P{depth}"))


def _y4m_depth(bits: int) -> int:
    """The pipe carries 8, 10, 12, 14 and 16 bits — never up from 8, never below what the source has."""
    for depth in (8, 10, 12, 14, 16):
        if bits <= depth:
            return depth

    return 16


_STEPS: dict[str, Step] = {
    "upscale": _upscale,
    "interpolate": _interpolate,
    "restore": restore.apply,
}
