"""Padding, tiling and plugin loading shared by every inference — whatever the frame's size or format.

Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import vapoursynth as vs
from vapoursynth import core

from tiling import ALIGN, OUTPUT_TILE, tile_for

# Engine profiles start here, so a smaller side is padded up to it.
MIN_SIDE = 32

_loaded: set[str] = set()


def pad(clip: vs.VideoNode) -> tuple[vs.VideoNode, int, int]:
    """Extends the frame to the inference grid with its own edge pixels.

    Returns the padded clip and the (right, bottom) padding added."""
    right = max(0, -clip.width % ALIGN)
    bottom = max(0, -clip.height % ALIGN)

    if clip.width + right < MIN_SIDE:
        right = MIN_SIDE - clip.width

    if clip.height + bottom < MIN_SIDE:
        bottom = MIN_SIDE - clip.height

    if right or bottom:
        clip = clip.std.AddBorders(right=right, bottom=bottom)

    return clip, right, bottom


def unpad(clip: vs.VideoNode, right: int, bottom: int, padded_width: int, padded_height: int) -> vs.VideoNode:
    """Crops what `pad` added, scaled by whatever the model did to the frame."""
    crop_right = round(right * clip.width / padded_width)
    crop_bottom = round(bottom * clip.height / padded_height)

    if crop_right or crop_bottom:
        clip = clip.std.Crop(right=crop_right, bottom=crop_bottom)

    return clip


def infer(
    inputs: list[vs.VideoNode],
    inference: dict[str, Any],
    streams: int,
    *,
    auto: bool = True,
    scale: int = 1,
    requested: list[int] | None = None,
) -> vs.VideoNode:
    """Runs a model over the input clips through the plugin the plan resolved.

    A frame that does not fit the engine, or whose output would not fit VRAM,
    tiles itself unless `auto` is off (interpolation must see whole frames to
    track motion); `requested` is a tile size the user chose."""
    load_plugin(inference["plugin"])

    model = getattr(core, inference["namespace"]).Model
    keywords: dict[str, Any] = {}

    if auto or requested is not None:
        size = tile_for(
            inputs[0].width,
            inputs[0].height,
            ceiling=tuple(inference["ceiling"]) if inference.get("ceiling") else None,
            scale=scale,
            output_cap=OUTPUT_TILE if auto else None,
            requested=tuple(requested) if requested is not None else None,
        )
        if size is not None:
            keywords["tilesize"], keywords["overlap"] = size

    half = bool(inference.get("half", False))
    prepared = [_at_precision(clip, half) for clip in inputs]

    if inference["engine"] is not None:
        result = model(prepared, engine_path=inference["engine"], num_streams=streams, **keywords)
    else:
        result = model(prepared, network_path=inference["onnx"], **keywords)

    return _at_precision(result, False) if half else result


def _at_precision(clip: vs.VideoNode, half: bool) -> vs.VideoNode:
    """Converts a clip between float32 and float16, keeping its color family (RGB or GRAY)."""
    if clip.format.color_family == vs.RGB:
        target = vs.RGBH if half else vs.RGBS
    elif clip.format.color_family == vs.GRAY:
        target = vs.GRAYH if half else vs.GRAYS
    else:
        return clip

    return clip if clip.format.id == target else clip.resize.Point(format=target)


def writable_plane(frame: vs.VideoFrame, index: int) -> np.ndarray:
    """A writable view of one plane of a frame the caller already copied — on any VapourSynth API."""
    if vs.__api_version__.api_major >= 4:
        return np.asarray(frame[index])

    return frame.get_write_array(index)


def load_plugin(path: str) -> None:
    """Loads a VapourSynth plugin once per process."""
    if path in _loaded:
        return

    core.std.LoadPlugin(path=path)
    _loaded.add(path)
