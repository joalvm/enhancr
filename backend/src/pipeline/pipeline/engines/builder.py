"""TensorRT engine build + cache, the enhancr speed trick preserved.

An engine is compiled for the exact GPU and TensorRT version, then cached
under `{model}-{fp}_{maxShape}_trt_{version}.engine`. First run pays the
compile; every later run loads the tuned binary. trtexec dynamic shapes
(min 8x8) let one engine serve any resolution up to the configured max.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

from ... import runtime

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


def build_engine(
    onnx_path: Path,
    model_id: str,
    fp16: bool,
    max_shape: str,
    opt_shape: str | None = None,
    trtexec: Path | None = None,
) -> Path:
    """Compile an ONNX model into a cached engine. Returns the engine path.

    `max_shape`/`opt_shape` are `HxW` strings; the optional dim is half of max
    so the engine's sweet spot sits at common resolutions.
    """
    if opt_shape is None:
        h, w = (int(part) for part in max_shape.lower().split("x"))
        opt_shape = f"{h // 2}x{w // 2}"

    out = engine_path(model_id, fp16, max_shape)
    discovered = runtime.trtexec_path()
    binary = str(trtexec or discovered or "trtexec")

    cmd: list[str] = [binary, f"--onnx={onnx_path}", f"--saveEngine={out}"]
    is_rtx = "tensorrt_rtx" in Path(binary).name.lower()
    if not is_rtx:
        cmd.append(_TACTICS)  # plain trtexec: cuDNN tactics on; TRT-RTX has no cuDNN
        if fp16:
            cmd.append("--fp16")
    # TRT-RTX picks precision internally — no fp16/tactics flags exist there.
    cmd.append(f"--minShapes=input:1x3x8x8")
    cmd.append(f"--optShapes=input:1x3x{opt_shape}")
    cmd.append(f"--maxShapes=input:1x3x{max_shape}")

    result = subprocess.run(cmd, capture_output=True, text=True, env=runtime.engine_env())
    if result.returncode != 0:
        tail = "\n".join(result.stderr.strip().splitlines()[-5:])
        raise RuntimeError(f"trtexec failed ({result.returncode}): {tail}")
    return out
