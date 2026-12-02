"""TensorRT engine build + cache — the enhancr speed trick preserved.

An engine is compiled for the exact GPU and TensorRT runtime, then cached
under `{model}-{fp}_{maxShape}_trt_{version}.engine`. The first job that
needs one pays the compile; every later job loads the tuned binary. The
version and precision in that name are cache keys, not claims: engines built
before TRT-RTX keep working under the same key.

Shapes come from the ONNX graph itself (see onnx_inputs), so any model the
user drops in gets a profile — single-input upscales and RIFE's single
11-channel input alike. Dynamic spatial dims span 32..max (32-aligned, the
granularity RIFE-class models demand); static dims are pinned as declared.
"""

from __future__ import annotations

import os
import re
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from .. import runtime
from ..errors import CANCELLED, ENGINE_FAILED, UNAVAILABLE, BackendError
from .onnx_inputs import InputInfo, inputs as onnx_inputs

TRT_VERSION = "10.16"

_TACTICS = "--tacticSources=+CUDNN,-CUBLAS,-CUBLAS_LT"
_ERROR_TAIL_LINES = 5
_ENGINE_NAME = re.compile(r"_(\d+)x(\d+)_trt_[\d.]+\.engine$")
_ACTIVATION = re.compile(r"Total Activation Memory: (\d+) bytes")
_WEIGHTS = re.compile(r"Total Weights Memory: (\d+) bytes")

# Ceilings a build may land on, largest first: the biggest a card holds is
# the one a job's engine gets (see fit.py), so resolution walks the ladder.
# The landscape ones at the bottom are what a heavier model fits on an 8 GB card.
CEILING_LADDER = (
    "4096x4096",
    "3840x3840",
    "3456x3456",
    "2560x2560",
    "1920x1920",
    "1088x1920",
    "720x1280",
    "576x1024",
)


@dataclass(frozen=True)
class Compiled:
    path: Path
    activation_mb: float | None  # what a frame the size of the ceiling takes while the model runs
    weights_mb: float | None


def engine_cache_dir() -> Path:
    base = os.environ.get("ENHANCR_ENGINE_CACHE")
    root = Path(base) if base else runtime.engines_dir()
    root.mkdir(parents=True, exist_ok=True)
    return root


def engine_path(model_id: str, fp16: bool, max_shape: str) -> Path:
    fp = "fp16" if fp16 else "fp32"
    name = f"{model_id}-{fp}_{max_shape}_trt_{TRT_VERSION}.engine"
    return engine_cache_dir() / name


def engine_ceiling(engine: Path) -> tuple[int, int] | None:
    """(height, width) an engine's profile accepts at most, read from its cache name.

    A frame larger than this must be tiled before inference; None when the
    name does not say (a hand-placed engine)."""
    match = _ENGINE_NAME.search(engine.name)
    if match is None:
        return None

    return int(match.group(1)), int(match.group(2))


def resolve_engine(model_id: str, fp16: bool = True) -> Path | None:
    """Best cached engine for a model, largest ceiling first."""
    for max_shape in CEILING_LADDER:
        candidate = engine_path(model_id, fp16, max_shape)
        if candidate.exists():
            return candidate

    return None


def build_engine(
    onnx_path: Path,
    model_id: str,
    fp16: bool,
    max_shape: str,
    opt_shape: str = "1088x1920",
    trtexec: Path | None = None,
    on_output: Callable[[str], None] | None = None,
    should_stop: Callable[[], bool] | None = None,
) -> Path:
    """Compile an ONNX model into a cached engine at one ceiling. Returns the engine path.

    `max_shape` is only a bound; `opt_shape` (default: the 1080p class) is
    what tactics tune to. Every line the builder prints reaches `on_output`,
    so a caller can show the build live; `should_stop` lets a cancelled job
    end a build that would take minutes."""
    return _compile(onnx_path, model_id, fp16, max_shape, opt_shape, trtexec, on_output, should_stop).path


def _compile(
    onnx_path: Path,
    model_id: str,
    fp16: bool,
    max_shape: str,
    opt_shape: str = "1088x1920",
    trtexec: Path | None = None,
    on_output: Callable[[str], None] | None = None,
    should_stop: Callable[[], bool] | None = None,
) -> Compiled:
    """One build, with what it says about the frame it serves: None for a number the builder did not print."""
    out = engine_path(model_id, fp16, max_shape)
    discovered = runtime.trtexec_path()
    if discovered is None:
        raise BackendError(UNAVAILABLE, "no TensorRT builder in runtime/bin (tensorrt_rtx.exe/trtexec.exe)")

    binary = str(trtexec or discovered)

    cmd: list[str] = [binary, f"--onnx={onnx_path}", f"--saveEngine={out}"]
    is_rtx = "tensorrt_rtx" in Path(binary).name.lower()
    if not is_rtx:
        cmd.append(_TACTICS)  # plain trtexec: cuDNN tactics on; TRT-RTX has no cuDNN
        if fp16:
            cmd.append("--fp16")
    # TRT-RTX picks precision internally — no fp16/tactics flags exist there.
    cmd.extend(_shape_flags(onnx_inputs(onnx_path), max_shape, opt_shape))
    # The builder's own speed trial asks for the memory of its largest frame;
    # the job measures speed itself, on frames that are really that size.
    cmd.append("--skipInference")

    tail: list[str] = []
    memory = {"activation_mb": None, "weights_mb": None}
    proc = subprocess.Popen(  # noqa: S603 — argv list, no shell; the binary is the app's own runtime
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=runtime.engine_env(),
    )

    assert proc.stdout is not None
    for line in proc.stdout:
        if should_stop is not None and should_stop():
            proc.kill()
            proc.wait()
            out.unlink(missing_ok=True)
            raise BackendError(CANCELLED, "Engine build cancelled")

        text = line.rstrip()
        if text == "":
            continue

        tail = (tail + [text])[-_ERROR_TAIL_LINES:]
        _remember(memory, line)
        _emit(on_output, text)

    code = proc.wait()
    if code != 0 or not out.exists():
        # A builder can save its engine and then die — out of memory while
        # trying it. Kept, the next job would load it and fail the same way.
        out.unlink(missing_ok=True)
        raise BackendError(ENGINE_FAILED, f"engine builder exited with code {code}:\n" + "\n".join(tail))

    return Compiled(out, memory["activation_mb"], memory["weights_mb"])


def _emit(on_output: Callable[[str], None] | None, line: str) -> None:
    if on_output is not None:
        on_output(line)


def _remember(memory: dict[str, float | None], line: str) -> None:
    activation = _megabytes_of(_ACTIVATION, line)
    weights = _megabytes_of(_WEIGHTS, line)

    if activation is not None:
        memory["activation_mb"] = activation

    if weights is not None:
        memory["weights_mb"] = weights


def _megabytes_of(pattern: re.Pattern[str], line: str) -> float | None:
    found = pattern.search(line)

    return None if found is None else int(found.group(1)) / 1024**2


def _ceil32(value: int) -> int:
    return (value + 31) // 32 * 32


def _dim_profile(dim, spatial: tuple[int, int, int] | None) -> tuple[int, int, int]:
    """(min, opt, max) for one declared dimension.

    Static dims are pinned as declared. Dynamic spatial dims use the given
    (min, opt, max) triple; other dynamics (batch, channels) collapse to 1 —
    the script feeds single frames with the model's own channel count."""
    if isinstance(dim, int):
        return dim, dim, dim
    if spatial is not None:
        return spatial

    return 1, 1, 1


def _shape_flags(model_inputs: list[InputInfo], max_shape: str, opt_shape: str) -> list[str]:
    """Per-input --minShapes/--optShapes/--maxShapes from the declared graph.

    `max_shape` is the HxW ceiling the engine must serve — generous, because
    a user's video can be any aspect ratio or size (portrait swaps H and W,
    and the script pads to the 32 grid). `opt_shape` is what tactics tune to:
    the common 1080p class, clamped inside the ceiling. Build VRAM tracks
    the opt; runtime VRAM tracks the actual frame."""
    h, w = (int(part) for part in max_shape.lower().split("x"))
    oh, ow = (int(part) for part in opt_shape.lower().split("x"))
    spatial_h = (32, _ceil32(min(oh, h)), _ceil32(h))
    spatial_w = (32, _ceil32(min(ow, w)), _ceil32(w))
    mins, opts, maxs = [], [], []

    for info in model_inputs:
        if all(isinstance(dim, int) for dim in info.dims):
            continue  # fully static input — no profile needed

        if len(info.dims) == 4:
            profiles = [
                _dim_profile(dim, spatial_h if index == 2 else spatial_w if index == 3 else None)
                for index, dim in enumerate(info.dims)
            ]
        else:
            profiles = [_dim_profile(dim, None) for dim in info.dims]

        mins.append(f"{info.name}:" + "x".join(str(p[0]) for p in profiles))
        opts.append(f"{info.name}:" + "x".join(str(p[1]) for p in profiles))
        maxs.append(f"{info.name}:" + "x".join(str(p[2]) for p in profiles))

    if not mins:
        return []

    return [
        f"--minShapes={','.join(mins)}",
        f"--optShapes={','.join(opts)}",
        f"--maxShapes={','.join(maxs)}",
    ]
