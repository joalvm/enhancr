"""Which engine ceiling a card can hold — decided before the big build, from one cheap measurement.

An engine's profile reaches up to a ceiling, and a frame the size of that
ceiling needs the working memory the builder reports for it — once per
parallel stream. A card that cannot spare that much still runs the model:
frames past the ceiling are tiled before inference (see render/tiling.py).

A model exported in fp16 asks for about half; under TensorRT-RTX a model
runs with the precision of its file, which is why fp32 ones are slow.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from ..errors import CANCELLED, ENGINE_FAILED, BackendError
from ..system.info import gpu_memory_mb
from .builder import CEILING_LADDER, Compiled, _compile

# What the rest of the computer needs the card for while a job renders: the
# desktop, the app, the encoder and the frames in flight.
HEADROOM_MB = 2048

# The share of a frame's working memory each parallel stream beyond the first adds.
STREAM_SHARE = 0.45

DEFAULT_STREAMS = 4
SMALLEST = CEILING_LADDER[-1]


@dataclass(frozen=True)
class Build:
    """One engine to build, and how its caller wants to hear about it."""

    onnx: Path
    model_id: str
    fp16: bool = True
    top: str = "4096x4096"  # the highest ceiling asked for
    opt: str = "1088x1920"  # the frame size tactics are tuned to
    streams: int = DEFAULT_STREAMS
    on_output: Callable[[str], None] | None = None
    should_stop: Callable[[], bool] | None = None


def frame_budget_mb(streams: int) -> float | None:
    """What a whole frame's inference may take on this card at once; None when the card does not say."""
    total = gpu_memory_mb()

    if total is None:
        return None

    return (total - HEADROOM_MB) / (1 + STREAM_SHARE * (streams - 1))


def _megapixels(shape: str) -> float:
    height, width = (int(part) for part in shape.split("x"))
    return height * width / 1e6


def build_engine_resilient(build: Build) -> Path:
    """The engine a job runs on: at the largest ceiling this card holds, or
    from the top of the ladder down when the card does not say. The ceiling
    steps down whenever a build fails."""
    budget = frame_budget_mb(build.streams)

    if budget is None:
        return _from_the_top(build)

    return _sized_to(build, budget)


def _compile_at(build: Build, shape: str) -> Compiled:
    return _compile(build.onnx, build.model_id, build.fp16, shape, build.opt, None, build.on_output, build.should_stop)


def _from_the_top(build: Build) -> Path:
    last: BackendError | None = None
    allowed = _megapixels(build.top)

    for shape in CEILING_LADDER:
        if _megapixels(shape) > allowed:
            continue

        try:
            return _compile_at(build, shape).path
        except BackendError as error:
            if error.code == CANCELLED:
                raise

            last = error
            _say(build, f"[engine.build] {build.model_id}: ceiling {shape} failed — trying smaller")

    if last is None:
        raise BackendError(ENGINE_FAILED, f"engine build for '{build.model_id}' had no ceiling to try")

    raise last


def _sized_to(build: Build, budget: float) -> Path:
    probe = _compile_at(build, SMALLEST)

    if probe.activation_mb is None:
        probe.path.unlink(missing_ok=True)
        return _from_the_top(build)

    chosen = _ceiling_for(probe, budget, build.top)

    if chosen == SMALLEST:
        return probe.path

    probe.path.unlink(missing_ok=True)

    return _measured_again(build, budget, chosen)


def _ceiling_for(probe: Compiled, budget: float, top: str) -> str:
    """The largest ceiling whose frames fit the budget, judged from the smallest build."""
    per_megapixel = probe.activation_mb / _megapixels(SMALLEST)
    room = budget - (probe.weights_mb or 0)
    allowed = _megapixels(top)

    for shape in CEILING_LADDER:
        if _megapixels(shape) <= allowed and per_megapixel * _megapixels(shape) <= room:
            return shape

    return SMALLEST


def _measured_again(build: Build, budget: float, chosen: str) -> Path:
    """Built where the small measurement says; measured there, and left for the next ceiling down while it overruns."""
    rung = CEILING_LADDER.index(chosen)
    last = len(CEILING_LADDER) - 1

    while True:
        built = _compile_at(build, CEILING_LADDER[rung])

        if _fits(built, budget) or rung == last:
            return built.path

        built.path.unlink(missing_ok=True)
        _say(
            build,
            f"[engine.build] {build.model_id}: ceiling {CEILING_LADDER[rung]} needs more memory than this card can give — trying smaller",
        )
        rung += 1


def _fits(built: Compiled, budget: float) -> bool:
    if built.activation_mb is None:
        return True

    return built.activation_mb + (built.weights_mb or 0) <= budget


def _say(build: Build, line: str) -> None:
    if build.on_output is not None:
        build.on_output(line)
