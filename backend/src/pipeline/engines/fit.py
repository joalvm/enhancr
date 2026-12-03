"""Which engine ceiling a card can hold — decided before the big build, from one cheap measurement.

An engine's profile reaches up to a ceiling, and a frame the size of that
ceiling needs the working memory the builder reports for it — once per
parallel stream. A card that cannot spare that much still runs the model:
frames past the ceiling are tiled before inference (see render/tiling.py).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from ..errors import CANCELLED, ENGINE_FAILED, BackendError
from ..system.info import gpu_memory_mb
from .builder import CEILING_LADDER, Compiled, CompileRequest, compile_engine

if TYPE_CHECKING:
    from collections.abc import Callable
    from pathlib import Path

HEADROOM_MB = 2048
STREAM_SHARE = 0.45
DEFAULT_STREAMS = 4
SMALLEST = CEILING_LADDER[-1]


@dataclass(frozen=True)
class Build:
    """One engine to build, and how its caller wants to hear about it."""

    onnx: Path
    model_id: str
    fp16: bool = True
    top: str = "4096x4096"
    opt: str = "1088x1920"
    streams: int = DEFAULT_STREAMS
    on_output: Callable[[str], None] | None = None
    should_stop: Callable[[], bool] | None = None


def frame_budget_mb(streams: int) -> float | None:
    """Memory budget for one frame's inference on this card, or None if unknown."""
    total = gpu_memory_mb()

    if total is None:
        return None

    return (total - HEADROOM_MB) / (1 + STREAM_SHARE * (streams - 1))


def megapixels(shape: str) -> float:
    height, width = (int(part) for part in shape.split("x"))
    return height * width / 1e6


def build_engine_resilient(build: Build) -> Path:
    """Build at the largest ceiling this card holds, stepping down on failure."""
    budget = frame_budget_mb(build.streams)

    if budget is None:
        return _from_the_top(build)

    return _sized_to(build, budget)


def _compile_at(build: Build, shape: str) -> Compiled:
    return compile_engine(
        CompileRequest(
            onnx_path=build.onnx,
            model_id=build.model_id,
            fp16=build.fp16,
            max_shape=shape,
            opt_shape=build.opt,
            on_output=build.on_output,
            should_stop=build.should_stop,
        )
    )


def _from_the_top(build: Build) -> Path:
    last: BackendError | None = None
    allowed = megapixels(build.top)

    for shape in CEILING_LADDER:
        if megapixels(shape) > allowed:
            continue

        try:
            return _compile_at(build, shape).path
        except BackendError as error:
            if error.code == CANCELLED:
                raise

            last = error
            _say(build, f"[engine.build] {build.model_id}: ceiling {shape} failed — trying smaller")

    if last is None:
        raise BackendError(
            ENGINE_FAILED, f"engine build for '{build.model_id}' had no ceiling to try"
        )

    raise last


def _sized_to(build: Build, budget: float) -> Path:
    probe = _compile_at(build, SMALLEST)

    if probe.activation_mb is None:
        probe.path.unlink(missing_ok=True)
        return _from_the_top(build)

    chosen = _ceiling_for(probe.activation_mb, probe.weights_mb, budget, build.top)

    if chosen == SMALLEST:
        return probe.path

    probe.path.unlink(missing_ok=True)
    return _measured_again(build, budget, chosen)


def _ceiling_for(activation_mb: float, weights_mb: float | None, budget: float, top: str) -> str:
    """The largest ceiling whose frames fit the budget, judged from the smallest build."""
    per_megapixel = activation_mb / megapixels(SMALLEST)
    room = budget - (weights_mb or 0)
    allowed = megapixels(top)

    for shape in CEILING_LADDER:
        if megapixels(shape) <= allowed and per_megapixel * megapixels(shape) <= room:
            return shape

    return SMALLEST


def _measured_again(build: Build, budget: float, chosen: str) -> Path:
    """Built at the predicted ceiling, stepping down while activation+weights exceed budget."""
    rung = CEILING_LADDER.index(chosen)
    last = len(CEILING_LADDER) - 1

    while True:
        shape = CEILING_LADDER[rung]
        built = _compile_at(build, shape)

        if _fits(built, budget) or rung == last:
            return built.path

        built.path.unlink(missing_ok=True)
        _say(
            build,
            f"[engine.build] {build.model_id}: ceiling {shape} "
            "needs more memory than this card can give — trying smaller",
        )
        rung += 1


def _fits(built: Compiled, budget: float) -> bool:
    if built.activation_mb is None:
        return True

    return built.activation_mb + (built.weights_mb or 0) <= budget


def _say(build: Build, line: str) -> None:
    if build.on_output is not None:
        build.on_output(line)
