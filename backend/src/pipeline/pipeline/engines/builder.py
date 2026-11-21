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


def _ceil32(value: int) -> int:
    return (value + 31) // 32 * 32


def _floor32(value: int) -> int:
    return max(32, value // 32 * 32)


def _dim_profile(dim, spatial: tuple[int, int] | None) -> tuple[int, int, int]:
    """(min, opt, max) for one declared dimension.

    Static dims are pinned as declared. Dynamic spatial dims scale with the
    profile ceiling; other dynamics (batch, channels) collapse to 1 — the
    script feeds single frames with the model's own channel count."""
    if isinstance(dim, int):
        return dim, dim, dim
    if spatial is not None:
        ceiling, half = spatial
        return 32, half, ceiling
    return 1, 1, 1


def _shape_flags(model_inputs: list[InputInfo], max_shape: str) -> list[str]:
    """Per-input --minShapes/--optShapes/--maxShapes from the declared graph.

    `max_shape` is the HxW ceiling the engine must serve (video dimensions;
    spatial values get padded up to the 32 grid by the script when needed)."""
    h, w = (int(part) for part in max_shape.lower().split("x"))
    spatial_h = (_ceil32(h), _floor32(h // 2))
    spatial_w = (_ceil32(w), _floor32(w // 2))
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
    opt_shape: str | None = None,
    trtexec: Path | None = None,
) -> Path:
    """Compile an ONNX model into a cached engine. Returns the engine path.

    `opt_shape` is unused legacy — the optimizer sits at half the ceiling,
    computed from the ONNX's own dynamic dims."""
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
    cmd.extend(_shape_flags(onnx_inputs(onnx_path), max_shape))

    result = subprocess.run(cmd, capture_output=True, text=True, env=runtime.engine_env())
    if result.returncode != 0:
        tail = "\n".join(result.stderr.strip().splitlines()[-5:])
        raise RuntimeError(f"trtexec failed ({result.returncode}): {tail}")
    return out
