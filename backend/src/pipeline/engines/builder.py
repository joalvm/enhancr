"""TensorRT engine build + cache — the speed trick preserved.

An engine is compiled for the exact GPU and TensorRT runtime, then cached
under `{model}-{fp}_{maxShape}_trt_{version}.engine`.
"""

from __future__ import annotations

import os
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from .. import runtime
from ..errors import CANCELLED, ENGINE_FAILED, UNAVAILABLE, BackendError
from .onnx_inputs import Dim, InputInfo
from .onnx_inputs import inputs as onnx_inputs

if TYPE_CHECKING:
    from collections.abc import Callable

TRT_VERSION = "10.16"

_TACTICS = "--tacticSources=+CUDNN,-CUBLAS,-CUBLAS_LT"
_ERROR_TAIL_LINES = 5
_ENGINE_NAME = re.compile(r"_(\d+)x(\d+)_trt_[\d.]+\.engine$")
_ACTIVATION = re.compile(r"Total Activation Memory: (\d+) bytes")
_WEIGHTS = re.compile(r"Total Weights Memory: (\d+) bytes")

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
    activation_mb: float | None
    weights_mb: float | None


@dataclass(frozen=True, slots=True)
class CompileRequest:
    onnx_path: Path
    model_id: str
    fp16: bool
    max_shape: str
    opt_shape: str = "1088x1920"
    trtexec: Path | None = None
    on_output: Callable[[str], None] | None = None
    should_stop: Callable[[], bool] | None = None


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
    """(height, width) an engine's profile accepts at most, read from its cache name."""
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


def build_engine(  # noqa: PLR0913, PLR0917 — public compatibility signature used by tests
    onnx_path: Path,
    model_id: str,
    fp16: bool,
    max_shape: str,
    opt_shape: str = "1088x1920",
    trtexec: Path | None = None,
    on_output: Callable[[str], None] | None = None,
    should_stop: Callable[[], bool] | None = None,
) -> Path:
    """Compile an ONNX model into a cached engine at one ceiling. Returns the engine path."""
    request = CompileRequest(
        onnx_path=onnx_path,
        model_id=model_id,
        fp16=fp16,
        max_shape=max_shape,
        opt_shape=opt_shape,
        trtexec=trtexec,
        on_output=on_output,
        should_stop=should_stop,
    )
    return compile_engine(request).path


def compile_engine(request: CompileRequest) -> Compiled:
    """One build, returning engine path and memory figures reported by the builder."""
    out = engine_path(request.model_id, request.fp16, request.max_shape)
    cmd = _build_command(request, out)
    tail, memory, code = _run_builder(cmd, out, request.on_output, request.should_stop)

    if code != 0 or not out.exists():
        out.unlink(missing_ok=True)
        raise BackendError(
            ENGINE_FAILED, f"engine builder exited with code {code}:\n" + "\n".join(tail)
        )

    return Compiled(out, memory["activation_mb"], memory["weights_mb"])


def _build_command(request: CompileRequest, out: Path) -> list[str]:
    discovered = runtime.trtexec_path()
    if discovered is None:
        raise BackendError(
            UNAVAILABLE, "no TensorRT builder in runtime/bin (tensorrt_rtx.exe/trtexec.exe)"
        )

    binary = str(request.trtexec or discovered)
    cmd: list[str] = [binary, f"--onnx={request.onnx_path}", f"--saveEngine={out}"]
    is_rtx = "tensorrt_rtx" in Path(binary).name.lower()
    if not is_rtx:
        cmd.append(_TACTICS)
        if request.fp16:
            cmd.append("--fp16")

    cmd.extend(shape_flags(onnx_inputs(request.onnx_path), request.max_shape, request.opt_shape))
    cmd.append("--skipInference")
    return cmd


def _run_builder(
    cmd: list[str],
    out: Path,
    on_output: Callable[[str], None] | None,
    should_stop: Callable[[], bool] | None,
) -> tuple[list[str], dict[str, float | None], int]:
    tail: list[str] = []
    memory: dict[str, float | None] = {"activation_mb": None, "weights_mb": None}
    with subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=runtime.engine_env(),
    ) as proc:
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

            tail = [*tail, text][-_ERROR_TAIL_LINES:]
            _remember(memory, line)
            if on_output is not None:
                on_output(text)

        return tail, memory, proc.wait()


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


_SHAPE_ALIGN = 64


def _ceil_align(value: int) -> int:
    return (value + _SHAPE_ALIGN - 1) // _SHAPE_ALIGN * _SHAPE_ALIGN


def _dim_profile(dim: Dim, spatial: tuple[int, int, int] | None) -> tuple[int, int, int]:
    """(min, opt, max) for one declared dimension."""
    if isinstance(dim, int):
        return dim, dim, dim
    if spatial is not None:
        return spatial

    return 1, 1, 1


def shape_flags(model_inputs: list[InputInfo], max_shape: str, opt_shape: str) -> list[str]:
    """Per-input --minShapes/--optShapes/--maxShapes from the declared graph."""
    h, w = (int(part) for part in max_shape.lower().split("x"))
    oh, ow = (int(part) for part in opt_shape.lower().split("x"))
    spatial_h = (_SHAPE_ALIGN, _ceil_align(min(oh, h)), _ceil_align(h))
    spatial_w = (_SHAPE_ALIGN, _ceil_align(min(ow, w)), _ceil_align(w))
    mins: list[str] = []
    opts: list[str] = []
    maxs: list[str] = []

    for info in model_inputs:
        if all(isinstance(dim, int) for dim in info.dims):
            continue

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
