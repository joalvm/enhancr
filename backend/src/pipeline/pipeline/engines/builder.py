"""TensorRT engine build + cache, the enhancr speed trick preserved.

An engine is compiled for the exact GPU and TensorRT version, then cached
under `{model}-{fp}_{maxShape}_trt_{version}.engine`. First run pays the
compile; every later run loads the tuned binary.

Shapes come from the ONNX graph itself (see onnx_inputs), so any model the
user drops in gets a profile — single-input upscales and RIFE's single
11-channel input alike. Dynamic spatial dims span 32..max (32-aligned, the
granularity RIFE-class models demand); static dims are pinned as declared.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

from ... import runtime
from .onnx_inputs import InputInfo, inputs as onnx_inputs

TRT_VERSION = "10.16"

_TACTICS = "--tacticSources=+CUDNN,-CUBLAS,-CUBLAS_LT"


def engine_cache_dir() -> Path:
    base = os.environ.get("ENHANCR_ENGINE_CACHE")
    root = Path(base) if base else runtime.engines_dir()
    root.mkdir(parents=True, exist_ok=True)
    return root


def engine_path(model_id: str, fp16: bool, max_shape: str) -> Path:
    fp = "fp16" if fp16 else "fp32"
    name = f"{model_id}-{fp}_{max_shape}_trt_{TRT_VERSION}.engine"
    return engine_cache_dir() / name


def is_cached(model_id: str, fp16: bool, max_shape: str) -> bool:
    return engine_path(model_id, fp16, max_shape).exists()


# Ceilings a build may have landed on, largest first — the build picks the
# biggest whose build-time context fits VRAM, so resolution walks the ladder.
CEILING_LADDER = ("4096x4096", "3840x3840", "3456x3456", "2560x2560")


def resolve_engine(model_id: str, fp16: bool) -> Path | None:
    """Best cached engine for a model, largest ceiling first."""
    for max_shape in CEILING_LADDER:
        candidate = engine_path(model_id, fp16, max_shape)
        if candidate.exists():
            return candidate
    return None


def build_engine_resilient(
    onnx_path: Path,
    model_id: str,
    fp16: bool,
    max_shape: str = "4096x4096",
    opt_shape: str = "1088x1920",
) -> Path:
    """Build at the requested ceiling; step down the ladder when the build
    context doesn't fit VRAM (its allocation scales with max pixels)."""
    requested_h, requested_w = (int(part) for part in max_shape.lower().split("x"))
    candidates = [max_shape]
    for shape in CEILING_LADDER:
        height, width = (int(part) for part in shape.split("x"))
        if height * width < requested_h * requested_w and shape not in candidates:
            candidates.append(shape)

    last_error: Exception | None = None
    for shape in candidates:
        try:
            return build_engine(onnx_path, model_id, fp16, shape, opt_shape)
        except RuntimeError as error:
            last_error = error
            print(f"[engine.build] {model_id}: ceiling {shape} failed — trying smaller", flush=True)
    assert last_error is not None  # candidates is never empty
    raise last_error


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


def build_engine(
    onnx_path: Path,
    model_id: str,
    fp16: bool,
    max_shape: str,
    opt_shape: str = "1088x1920",
    trtexec: Path | None = None,
) -> Path:
    """Compile an ONNX model into a cached engine. Returns the engine path.

    `max_shape` is only a bound; `opt_shape` (default: the 1080p class) is
    what tactics tune to and what the builder allocates."""
    out = engine_path(model_id, fp16, max_shape)
    discovered = runtime.trtexec_path()
    if discovered is None:
        raise FileNotFoundError("no TensorRT builder in runtime/bin (tensorrt_rtx.exe/trtexec.exe)")
    binary = str(trtexec or discovered)

    cmd: list[str] = [binary, f"--onnx={onnx_path}", f"--saveEngine={out}"]
    is_rtx = "tensorrt_rtx" in Path(binary).name.lower()
    if not is_rtx:
        cmd.append(_TACTICS)  # plain trtexec: cuDNN tactics on; TRT-RTX has no cuDNN
        if fp16:
            cmd.append("--fp16")
    # TRT-RTX picks precision internally — no fp16/tactics flags exist there.
    cmd.extend(_shape_flags(onnx_inputs(onnx_path), max_shape, opt_shape))

    result = subprocess.run(cmd, capture_output=True, text=True, env=runtime.engine_env())
    if result.returncode != 0:
        tail = "\n".join(result.stderr.strip().splitlines()[-5:])
        raise RuntimeError(f"trtexec failed ({result.returncode}): {tail}")
    return out
