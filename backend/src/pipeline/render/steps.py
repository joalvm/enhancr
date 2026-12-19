"""Processing steps: each takes a clip of any size/format and hands output to the next.

Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

import json
import sys
from collections.abc import Callable
from typing import Any

import deband
import denoise
import grain
import numpy as np
import sharpen
import spatial
import temporal
import vapoursynth as vs
from color import Color, to_rgb, to_yuv
from inference import infer, load_plugin, pad, unpad, writable_plane
from stream_fit import MB_PER_MEGAPIXEL
from upscale import upscale
from vapoursynth import core

Step = Callable[[dict[str, Any], vs.VideoNode, Color, vs.VideoNode], vs.VideoNode]


def load(plan: dict[str, Any]) -> vs.VideoNode:
    """The source video as VapourSynth sees it: read straight from the file, nothing cached."""
    core.std.LoadPlugin(path=plan["plugins"]["lsmas"])
    source = core.lsmas.LWLibavSource(source=plan["source"], cache=0)

    if source.num_frames == 0:
        raise ValueError(f"{plan['source']} has no frames")

    return source


# What a saved pass hands back with its frames: the tags VapourSynth converts color by. Never the
# range: a pass is limited-range YUV, as the chain writes everything, while the video it comes
# from may be tagged full — read as that, it would be another picture.
COLOR_TAGS = ("_Matrix", "_Transfer", "_Primaries")


def resume(saved: dict[str, Any], first: vs.VideoFrame) -> vs.VideoNode:
    """The pass the leg before saved, with the video's own frame count, rate and color tags.

    A leg that is not the first starts here rather than at the video: what the model before it
    made is on disk, so the two never hold the card together. `first` is a frame of the video,
    which lends the color tags it was tagged with."""
    clip = core.lsmas.LWLibavSource(source=saved["path"], cache=0)

    if clip.num_frames != saved["frames"]:
        raise ValueError(
            f"the saved pass {saved['path']} has {clip.num_frames} frames, "
            f"not the {saved['frames']} the leg before announced"
        )

    tags = first.props
    carried = {name: value for name in COLOR_TAGS if (value := tags.get(name)) is not None}
    clip = core.std.SetFrameProps(clip, **carried)

    return core.std.AssumeFPS(clip, fpsnum=saved["fpsNum"], fpsden=saved["fpsDen"])


def apply(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    # A filter pass names the plugin it needs; loading is idempotent, so chains that repeat
    # one stay safe. Every module's own apply starts straight at its filter.
    for path in (step.get("plugins") or {}).values():
        load_plugin(path)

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
            }
        )
        + "\n"
    )
    sys.stderr.flush()


def _interpolate(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    del source
    multi = int(step["multiplier"])

    if step["sceneDetection"]:
        core.std.LoadPlugin(path=step["misc"])
        clip = core.misc.SCDetect(clip=clip, threshold=float(step["sceneThreshold"]))

    padded, right, bottom = pad(to_rgb(clip, color))
    inputs = _rife_inputs(padded, multi, bool(step["sceneDetection"]))
    output = infer(
        inputs, step["inference"], step["streams"], auto=False, cost=MB_PER_MEGAPIXEL["interpolate"]
    )
    out = _interleave_frames(padded, output, multi)
    return unpad(out, right, bottom, (padded.width, padded.height))


def _rife_inputs(source: vs.VideoNode, multi: int, scene_detection: bool) -> list[vs.VideoNode]:
    calls = source.num_frames * (multi - 1)
    initial = core.std.Interleave([source] * (multi - 1))
    terminal = source.std.DuplicateFrames(frames=source.num_frames - 1).std.Trim(first=1)
    terminal = core.std.Interleave([terminal] * (multi - 1))

    if scene_detection:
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

    return [
        initial,
        terminal,
        timepoint,
        _meshgrid(source, np.linspace(-1.0, 1.0, source.width, dtype=np.float32)[None, :], calls),
        _meshgrid(source, np.linspace(-1.0, 1.0, source.height, dtype=np.float32)[:, None], calls),
        source.std.BlankClip(format=vs.GRAYS, color=2 / (source.width - 1), length=calls),
        source.std.BlankClip(format=vs.GRAYS, color=2 / (source.height - 1), length=calls),
    ]


def _interleave_frames(source: vs.VideoNode, output: vs.VideoNode, multi: int) -> vs.VideoNode:
    if multi == 2:
        return core.std.Interleave([source, output])

    between = [output.std.SelectEvery(multi - 1, index) for index in range(multi - 1)]
    return core.std.Interleave([source, *between])


def _timepoint_writer(multi: int) -> Callable[[int, vs.VideoFrame], vs.VideoFrame]:
    def write(n: int, f: vs.VideoFrame) -> vs.VideoFrame:
        out = f.copy()
        held = f.props.get("_SceneChangeNext")
        writable_plane(out, 0)[...] = 0.0 if held else (n % (multi - 1) + 1) / multi
        return out

    return write


def _meshgrid(clip: vs.VideoNode, values: np.ndarray[Any, Any], length: int) -> vs.VideoNode:
    """A one-frame GRAYS clip holding `values`, repeated to `length` frames."""
    blank = clip.std.BlankClip(format=vs.GRAYS, length=1)

    def fill(n: int, f: vs.VideoFrame) -> vs.VideoFrame:
        del n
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
    """The pipe carries 8, 10, 12, 14 and 16 bits without upscaling 8-bit sources."""
    for depth in (8, 10, 12, 14, 16):
        if bits <= depth:
            return depth

    return 16


_STEPS: dict[str, Step] = {
    "upscale": upscale,
    "interpolate": _interpolate,
    "deband": deband.apply,
    "temporal": temporal.apply,
    "denoise": denoise.apply,
    "spatial": spatial.apply,
    "sharpen": sharpen.apply,
    "grain": grain.apply,
}
