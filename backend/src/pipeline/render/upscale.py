"""The upscale step: the model as many times as the size asked needs, then the exact fit.

Runs inside VSPipe's embedded Python.
"""

from __future__ import annotations

import sys
from typing import TYPE_CHECKING, Any

from color import Color, to_rgb
from inference import infer, pad, unpad
from sizing import Size, asked, said
from stream_fit import MB_PER_MEGAPIXEL

if TYPE_CHECKING:
    import vapoursynth as vs


def upscale(
    step: dict[str, Any], clip: vs.VideoNode, color: Color, source: vs.VideoNode
) -> vs.VideoNode:
    """The picture at the size asked for; a step saved without one goes by its model, under 4K."""
    del source
    inference = step["inference"]
    scale = int(inference.get("scale") or 1)
    route = asked(clip.width, clip.height, scale, step.get("target"))
    # The leg that is the first of two passes runs one; the next reads what it saved and runs the
    # other — from there the step is a single pass, so the route is said once, for both.
    passes = int(step.get("passes") or len(route))

    if route:
        sys.stderr.write(said(clip.width, clip.height, scale, route) + "\n")
        sys.stderr.flush()

    out = to_rgb(clip, color)

    for size in route[:passes] or [None]:
        out = _pass(step, inference, scale, out)
        if size is not None:
            out = _fit(out, size)

    return out


def _pass(
    step: dict[str, Any], inference: dict[str, Any], scale: int, clip: vs.VideoNode
) -> vs.VideoNode:
    """One run of the model over the frame, padded to its grid and cropped back."""
    padded, right, bottom = pad(clip)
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
        scale=scale,
        requested=step.get("tile"),
        cost=MB_PER_MEGAPIXEL["upscale"],
    )

    return unpad(out, right, bottom, (padded.width, padded.height))


def _fit(clip: vs.VideoNode, size: Size) -> vs.VideoNode:
    """The picture at exactly that size: Lanczos makes it smaller, Bicubic makes it larger."""
    if (clip.width, clip.height) == size:
        return clip

    resizer = clip.resize.Lanczos if clip.width > size[0] else clip.resize.Bicubic

    return resizer(size[0], size[1])
