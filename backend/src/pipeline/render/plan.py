"""Turns a job spec into a render plan before a single frame is requested.

Every path resolved, every requirement checked: the runtime binaries, the
plugins each mode needs, the models and their engines. Reads the runtime
layout and the model cache, never a frame. Whatever is missing raises a
BackendError the caller can show as it is.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from .. import runtime
from ..engines.builder import engine_ceiling, engine_path, resolve_engine
from ..engines.onnx_inputs import fixed_size, inputs as onnx_inputs, takes_half
from ..errors import BAD_REQUEST, NOT_FOUND, UNAVAILABLE, BackendError
from ..models.catalog import model_file, model_scale

CONTAINERS = ("mkv", "mp4", "webm")
CODECS = ("auto", "hevc", "h264", "av1")
MULTIPLIERS = (2, 3, 4)
FIDELITY_PRESETS = {0.2: "w02", 0.5: "w05", 0.7: "w07"}
RESTORE_MODES = ("deband", "temporal", "denoiseML", "spatial", "sharpen", "grain", "faces")
RESTORE_PLUGINS = {
    "deband": ("f3kdb", "neo-f3kdb.dll"),
    "temporal": ("mv", "neo-mv.dll"),
    "spatial": ("fft3d", "neo-fft3d.dll"),
    "sharpen": ("akarin", "akarin.dll"),
    "grain": ("grain", "AddGrain.dll"),
}
# A user who turns tiling on without a size gets a conservative square.
DEFAULT_TILE = (512, 512)
MAX_STREAMS = 16


def build_plan(spec: dict[str, Any]) -> dict[str, Any]:
    """The plan a job runs on. Raises BackendError for anything the job needs and lacks."""
    job_id = spec.get("id")
    source = _source(spec)
    steps = spec.get("steps")

    if not isinstance(job_id, str) or job_id == "":
        raise BackendError(BAD_REQUEST, "The job has no id")

    if not isinstance(steps, list) or not steps:
        raise BackendError(BAD_REQUEST, "The job has no steps")

    _require_binaries()

    return {
        "jobId": job_id,
        "source": str(source),
        "output": _output(spec.get("output"), source),
        "steps": [_step(step, index) for index, step in enumerate(steps)],
        "plugins": {"lsmas": _plugin("LSMASHSource.dll", "the runtime has no source reader:")},
        "preload": _preload(),
    }


def _source(spec: dict[str, Any]) -> Path:
    named = spec.get("inputPath")

    if not isinstance(named, str) or named == "":
        raise BackendError(BAD_REQUEST, "The job names no input video")

    source = Path(named)
    if not source.exists():
        raise BackendError(NOT_FOUND, f"Input video not found: {named}")

    return source


def _output(raw: Any, source: Path) -> dict[str, Any]:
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
        "quality": int(_number(output.get("quality", 18), "quality", "", 1, 51)),
        "hardwareEncoder": bool(output.get("hardwareEncoder", True)),
    }


def _step(step: Any, index: int) -> dict[str, Any]:
    label = f"Step {index + 1}"

    if not isinstance(step, dict):
        raise BackendError(BAD_REQUEST, f"{label} is not a step")

    kind = step.get("kind")

    if kind == "upscale":
        return _upscale(step, label)

    if kind == "interpolate":
        return _interpolate(step, label)

    if kind == "restore":
        return _restore(step, label)

    raise BackendError(BAD_REQUEST, f"{label} has an unknown kind: {kind!r}")


def _upscale(step: dict[str, Any], label: str) -> dict[str, Any]:
    tile = None
    if step.get("tiling"):
        tile = _tile(step.get("tileSize"), label)

    model_id = _model_id(step, label)

    return {
        "kind": "upscale",
        "model": model_id,
        "inference": _inference(model_id, label),
        "tile": list(tile) if tile is not None else None,
        "streams": _streams(step, label),
    }


def _interpolate(step: dict[str, Any], label: str) -> dict[str, Any]:
    multiplier = step.get("multiplier", 2)
    if multiplier not in MULTIPLIERS:
        raise BackendError(BAD_REQUEST, f"{label}: the multiplier must be 2, 3 or 4")

    scene = bool(step.get("sceneDetection", False))
    misc = runtime.plugin_path("misc.dll")
    if scene and not misc.exists():
        scene = False  # interpolated cuts are the price; the job still runs

    model_id = _model_id(step, label)

    return {
        "kind": "interpolate",
        "model": model_id,
        "inference": _inference(model_id, label),
        "multiplier": multiplier,
        "sceneDetection": scene,
        "sceneThreshold": _number(step.get("sceneThreshold", 0.18), "sceneThreshold", label, 0.05, 1),
        "misc": str(misc),
        "streams": _streams(step, label),
    }


def _restore(step: dict[str, Any], label: str) -> dict[str, Any]:
    enabled = [mode for mode in RESTORE_MODES if _enabled(step, mode)]

    if not enabled:
        raise BackendError(BAD_REQUEST, f"{label}: the restore step has no mode enabled — nothing to do")

    plugins = {
        key: _plugin(dll, f"{label}: {mode} needs")
        for mode, (key, dll) in RESTORE_PLUGINS.items()
        if mode in enabled
    }

    return {
        "kind": "restore",
        "deband": _mode(step, "deband", {"range": 15, "y": 64, "cb": 64, "cr": 64}, label),
        "temporal": _mode(step, "temporal", {"thsad": 400, "blockSize": 16}, label),
        "denoise": _denoise(step, label),
        "spatial": _mode(step, "spatial", {"sigma": 2, "blockSize": 16}, label),
        "sharpen": _mode(step, "sharpen", {"strength": 0.4}, label),
        "grain": _mode(step, "grain", {"strength": 4, "seed": 1}, label),
        "faces": _faces(step, label),
        "plugins": plugins,
    }


def _denoise(step: dict[str, Any], label: str) -> dict[str, Any]:
    if not _enabled(step, "denoiseML"):
        return {"enabled": False}

    if not step.get("model"):
        raise BackendError(BAD_REQUEST, f"{label}: ML denoise is on but names no model")

    return {
        "enabled": True,
        "sigma": _number(step["denoiseML"].get("sigma", 15), "denoiseML.sigma", label, 1, 100),
        "inference": _inference(step["model"], label),
        "streams": _streams(step, label),
    }


def _faces(step: dict[str, Any], label: str) -> dict[str, Any]:
    if not _enabled(step, "faces"):
        return {"enabled": False}

    config = step["faces"]
    _plugin("vstrt_rtx.dll", f"{label}: faces need TensorRT, and")
    fidelity = _number(config.get("fidelity", 0.5), "faces.fidelity", label, 0, 1)
    preset = min(FIDELITY_PRESETS, key=lambda value: abs(value - fidelity))

    return {
        "enabled": True,
        "maxFaces": int(_number(config.get("maxFaces", 4), "faces.maxFaces", label, 1, 8)),
        "det": _face_model("yunet-merged", "yunet-merged.onnx", "640x640"),
        "face": _face_model(
            f"codeformer-{FIDELITY_PRESETS[preset]}",
            f"codeformer-{FIDELITY_PRESETS[preset]}-1out.onnx",
            "512x512",
        ),
    }


def _face_model(model_id: str, onnx_name: str, shape: str) -> dict[str, Any]:
    onnx = runtime.models_dir() / "faces" / onnx_name
    if not onnx.exists():
        raise BackendError(NOT_FOUND, f"faces needs {onnx} — it is missing from the models folder")

    engine = engine_path(model_id, True, shape)
    resolved = engine if engine.exists() else None

    return {
        "modelId": model_id,
        "onnx": str(onnx),
        "engine": str(resolved) if resolved else None,
        "ceiling": list(engine_ceiling(resolved)) if resolved else None,
        "tensorrtOnly": True,
    }


def _inference(model_id: str, label: str) -> dict[str, Any]:
    """Where a whole-frame model runs: a cached engine, or its ONNX until one is built."""
    onnx = model_file(model_id)
    if not onnx.exists():
        raise BackendError(NOT_FOUND, f"{label}: no ONNX for model '{model_id}' — install it in the models folder")

    try:
        declared = onnx_inputs(onnx)
    except ValueError as error:
        raise BackendError(NOT_FOUND, f"{label}: '{model_id}' is not an ONNX model — {error}") from error

    size = fixed_size(declared)
    if size is not None:
        raise BackendError(
            BAD_REQUEST,
            f"{label}: model '{model_id}' only accepts {size[1]}×{size[0]} input, "
            f"so it cannot process whole frames",
        )

    engine = resolve_engine(model_id)

    if engine is not None or runtime.trtexec_path() is not None:
        _plugin("vstrt_rtx.dll", f"{label}: model '{model_id}' runs through TensorRT, and")
    else:
        _plugin("vsov.dll", f"{label}: no TensorRT builder and")

    return {
        "modelId": model_id,
        "onnx": str(onnx),
        "engine": str(engine) if engine is not None else None,
        "ceiling": list(engine_ceiling(engine)) if engine is not None else None,
        "scale": model_scale(model_id),
        "half": takes_half(declared),
    }


def _enabled(step: dict[str, Any], mode: str) -> bool:
    config = step.get(mode)
    return isinstance(config, dict) and bool(config.get("enabled"))


def _mode(step: dict[str, Any], mode: str, defaults: dict[str, Any], label: str) -> dict[str, Any]:
    """One mode's settings with every number present — defaults for a mode that is off."""
    enabled = _enabled(step, mode)
    config = step[mode] if enabled else {}

    return {
        "enabled": enabled,
        **{
            key: type(default)(_number(config.get(key, default), f"{mode}.{key}", label))
            for key, default in defaults.items()
        },
    }


def _model_id(step: dict[str, Any], label: str) -> str:
    model = step.get("model")
    if not isinstance(model, str) or model == "":
        raise BackendError(BAD_REQUEST, f"{label} names no model")

    return model


def _number(value: Any, field: str, label: str, low: float | None = None, high: float | None = None) -> Any:
    """A finite number inside [low, high] — anything else is a malformed job."""
    where = f"{label}: {field}" if label else field
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise BackendError(BAD_REQUEST, f"{where} must be a number, got {value!r}")

    if (low is not None and value < low) or (high is not None and value > high):
        raise BackendError(BAD_REQUEST, f"{where} must be between {low} and {high}, got {value!r}")

    return value


def _tile(raw: Any, label: str) -> tuple[int, int]:
    if raw is None:
        return DEFAULT_TILE

    parts = str(raw).lower().split("x")
    if len(parts) != 2 or not all(part.isdigit() and int(part) > 0 for part in parts):
        raise BackendError(BAD_REQUEST, f"{label}: tileSize is written as <width>x<height>, got {raw!r}")

    return int(parts[0]), int(parts[1])


def _streams(step: dict[str, Any], label: str) -> int:
    return int(_number(step.get("numStreams", 4), "numStreams", label, 1, MAX_STREAMS))


def _plugin(name: str, purpose: str) -> str:
    path = runtime.plugin_path(name)
    if not path.exists():
        raise BackendError(NOT_FOUND, f"{purpose} {name} is missing from the runtime plugins folder")

    return str(path)


def _require_binaries() -> None:
    vspipe = runtime.vspipe_path()
    ffmpeg = runtime.ffmpeg_path()
    missing = [str(path) for path in (vspipe, ffmpeg) if not path.exists()]

    if missing:
        raise BackendError(UNAVAILABLE, "the runtime is incomplete, missing: " + ", ".join(missing))


def _preload() -> list[str]:
    """DLLs VapourSynth cannot resolve on its own when a plugin needs them by name."""
    fftw = runtime.plugin_path("libfftw3f-3.dll")

    return [str(fftw)] if fftw.exists() else []
