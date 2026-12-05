"""Padding, tiling and plugin loading shared by every inference.

Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

import sys
from typing import Any

import numpy as np
import vapoursynth as vs
from tiling import OUTPUT_TILE, pad_for, tile_for, tile_line
from vapoursynth import core

_loaded: set[str] = set()


def pad(clip: vs.VideoNode) -> tuple[vs.VideoNode, int, int]:
    """Extends the frame to the inference grid with its own edge pixels."""
    right, bottom = pad_for(clip.width, clip.height)

    if right or bottom:
        clip = clip.std.AddBorders(right=right, bottom=bottom)

    return clip, right, bottom


def unpad(
    clip: vs.VideoNode, right: int, bottom: int, padded_size: tuple[int, int]
) -> vs.VideoNode:
    """Crops what `pad` added, scaled by whatever the model did to the frame."""
    padded_width, padded_height = padded_size
    crop_right = round(right * clip.width / padded_width)
    crop_bottom = round(bottom * clip.height / padded_height)

    if crop_right or crop_bottom:
        clip = clip.std.Crop(right=crop_right, bottom=crop_bottom)

    return clip


def infer(  # noqa: PLR0913 — keyword-only options keep call sites explicit
    inputs: list[vs.VideoNode],
    inference: dict[str, Any],
    streams: int,
    *,
    auto: bool = True,
    scale: int = 1,
    requested: list[int] | None = None,
) -> vs.VideoNode:
    """Runs a model over the input clips through the plugin the plan resolved."""
    load_plugin(inference["plugin"])

    model = getattr(core, inference["namespace"]).Model
    keywords: dict[str, Any] = {}

    if auto or requested is not None:
        raw_ceiling = inference.get("ceiling")
        ceiling = (int(raw_ceiling[0]), int(raw_ceiling[1])) if raw_ceiling else None
        req_tile = (int(requested[0]), int(requested[1])) if requested is not None else None
        size = tile_for(
            inputs[0].width,
            inputs[0].height,
            ceiling=ceiling,
            scale=scale,
            output_cap=OUTPUT_TILE if auto else None,
            requested=req_tile,
        )
        if size is not None:
            keywords["tilesize"], keywords["overlap"] = size
            _say_tiling(inputs[0], size[0], size[1])

    half = bool(inference.get("half", False))
    prepared = [_at_precision(clip, half) for clip in inputs]

    if inference["engine"] is not None:
        result = model(prepared, engine_path=inference["engine"], num_streams=streams, **keywords)
    else:
        result = model(prepared, network_path=inference["onnx"], **keywords)

    return _at_precision(result, False) if half else result


def _say_tiling(frame: vs.VideoNode, tile: list[int], overlap: list[int]) -> None:
    """One line on stderr — it reaches the job log — saying what each frame is cut into."""
    sys.stderr.write(tile_line(frame.width, frame.height, tile, overlap) + "\n")
    sys.stderr.flush()


def _at_precision(clip: vs.VideoNode, half: bool) -> vs.VideoNode:
    """Converts a clip between float32 and float16, keeping its color family."""
    if clip.format.color_family == vs.RGB:
        target = vs.RGBH if half else vs.RGBS
    elif clip.format.color_family == vs.GRAY:
        target = vs.GRAYH if half else vs.GRAYS
    else:
        return clip

    return clip if clip.format.id == target else clip.resize.Point(format=target)


def writable_plane(frame: vs.VideoFrame, index: int) -> np.ndarray[Any, Any]:
    """A writable view of one plane of a frame the caller already copied."""
    if vs.__api_version__.api_major >= 4:
        return np.asarray(frame[index])

    return frame.get_write_array(index)


def load_plugin(path: str) -> None:
    """Loads a VapourSynth plugin once per process."""
    if path in _loaded:
        return

    core.std.LoadPlugin(path=path)
    _loaded.add(path)
