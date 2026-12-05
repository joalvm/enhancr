"""Validation and runtime lookup helpers for building a render plan (stdlib only)."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from .. import runtime
from ..engines.builder import engine_ceiling, engine_path, resolve_engine
from ..engines.onnx_inputs import fixed_size, takes_half
from ..engines.onnx_inputs import inputs as onnx_inputs
from ..errors import BAD_REQUEST, NOT_FOUND, UNAVAILABLE, BackendError
from ..models.catalog import model_file, model_scale
from .sizing import OUTPUT_SIZES

CONTAINERS = ("mkv", "mp4", "webm")
CODECS = ("auto", "hevc", "h264", "av1")
DEFAULT_TILE = (512, 512)
MAX_STREAMS = 16


def require_source(spec: dict[str, Any]) -> Path:
    named = spec.get("inputPath")

    if not isinstance(named, str) or named == "":
        raise BackendError(BAD_REQUEST, "The job names no input video")

    source = Path(named)
    if not source.exists():
        raise BackendError(NOT_FOUND, f"Input video not found: {named}")

    return source


def parse_output(raw: Any, source: Path) -> dict[str, Any]:
    output = raw if isinstance(raw, dict) else {}
    container = output.get("container", "mkv")
    codec = output.get("videoCodec", "auto")

    if container not in CONTAINERS:
        raise BackendError(BAD_REQUEST, f"Unsupported output container: {container!r}")

    if codec not in CODECS:
        raise BackendError(BAD_REQUEST, f"Unsupported video codec: {codec!r}")

    return {
        "directory": str(output.get("directory") or source.parent),
        "container": container,
        "videoCodec": codec,
        "quality": int(parse_number(output.get("quality", 18), "quality", "", (1, 51))),
        "hardwareEncoder": bool(output.get("hardwareEncoder", True)),
    }


def resolve_face_model(model_id: str, onnx_name: str, shape: str) -> dict[str, Any]:
    onnx = runtime.models_dir() / "faces" / onnx_name
    if not onnx.exists():
        raise BackendError(NOT_FOUND, f"faces needs {onnx} — it is missing from the models folder")

    engine = engine_path(model_id, True, shape)
    resolved = engine if engine.exists() else None
    ceiling = engine_ceiling(resolved) if resolved is not None else None

    return {
        "modelId": model_id,
        "onnx": str(onnx),
        "engine": str(resolved) if resolved is not None else None,
        "ceiling": list(ceiling) if ceiling is not None else None,
        "tensorrtOnly": True,
    }


def resolve_inference(model_id: str, label: str) -> dict[str, Any]:
    """Where a whole-frame model runs: a cached engine, or its ONNX until one is built."""
    onnx = model_file(model_id)
    if not onnx.exists():
        raise BackendError(
            NOT_FOUND, f"{label}: no ONNX for model '{model_id}' — install it in the models folder"
        )

    try:
        declared = onnx_inputs(onnx)
    except ValueError as error:
        raise BackendError(
            NOT_FOUND, f"{label}: '{model_id}' is not an ONNX model — {error}"
        ) from error

    size = fixed_size(declared)
    if size is not None:
        raise BackendError(
            BAD_REQUEST,
            f"{label}: model '{model_id}' only accepts {size[1]}×{size[0]} input, "
            "so it cannot process whole frames",
        )

    engine = resolve_engine(model_id)
    if engine is not None or runtime.trtexec_path() is not None:
        require_plugin("vstrt_rtx.dll", f"{label}: model '{model_id}' runs through TensorRT, and")
    else:
        require_plugin("vsov.dll", f"{label}: no TensorRT builder and")

    ceiling = engine_ceiling(engine) if engine is not None else None
    return {
        "modelId": model_id,
        "onnx": str(onnx),
        "engine": str(engine) if engine is not None else None,
        "ceiling": list(ceiling) if ceiling is not None else None,
        "scale": model_scale(model_id),
        "half": takes_half(declared),
    }


def parse_model_id(step: dict[str, Any], label: str) -> str:
    model = step.get("model")
    if not isinstance(model, str) or model == "":
        raise BackendError(BAD_REQUEST, f"{label} names no model")

    return model


def parse_number(
    value: Any,
    field: str,
    label: str,
    bounds: tuple[float | None, float | None] = (None, None),
) -> Any:
    """A finite number inside [low, high] — anything else is a malformed job."""
    low, high = bounds
    where = f"{label}: {field}" if label else field
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise BackendError(BAD_REQUEST, f"{where} must be a number, got {value!r}")

    if (low is not None and value < low) or (high is not None and value > high):
        raise BackendError(BAD_REQUEST, f"{where} must be between {low} and {high}, got {value!r}")

    return value


def parse_size(raw: Any, label: str) -> int | None:
    """The short side the picture must end with; None for a step saved before sizes existed."""
    if raw is None:
        return None

    if isinstance(raw, bool) or not isinstance(raw, int) or raw not in OUTPUT_SIZES:
        sizes = ", ".join(str(size) for size in OUTPUT_SIZES)
        raise BackendError(BAD_REQUEST, f"{label}: size must be one of {sizes}, got {raw!r}")

    return raw


def parse_tile(raw: Any, label: str) -> tuple[int, int]:
    if raw is None:
        return DEFAULT_TILE

    parts = str(raw).lower().split("x")
    if len(parts) != 2 or not all(part.isdigit() and int(part) > 0 for part in parts):
        raise BackendError(
            BAD_REQUEST, f"{label}: tileSize is written as <width>x<height>, got {raw!r}"
        )

    return int(parts[0]), int(parts[1])


def parse_streams(step: dict[str, Any], label: str) -> int:
    return int(parse_number(step.get("numStreams", 4), "numStreams", label, (1, MAX_STREAMS)))


def require_plugin(name: str, purpose: str) -> str:
    path = runtime.plugin_path(name)
    if not path.exists():
        raise BackendError(
            NOT_FOUND, f"{purpose} {name} is missing from the runtime plugins folder"
        )

    return str(path)


def require_binaries() -> None:
    vspipe = runtime.vspipe_path()
    ffmpeg = runtime.ffmpeg_path()
    missing = [str(path) for path in (vspipe, ffmpeg) if not path.exists()]

    if missing:
        raise BackendError(UNAVAILABLE, "the runtime is incomplete, missing: " + ", ".join(missing))


def preload_libraries() -> list[str]:
    """DLLs VapourSynth cannot resolve on its own when a plugin needs them by name."""
    fftw = runtime.plugin_path("libfftw3f-3.dll")
    return [str(fftw)] if fftw.exists() else []
