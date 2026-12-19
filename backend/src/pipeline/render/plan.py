"""Turns a job spec into a render plan before a single frame is requested.

Every path resolved, every requirement checked: the runtime binaries, the
plugins each mode needs, the models and their engines. Reads the runtime
layout and the model cache, never a frame.
"""

from __future__ import annotations

from typing import Any

from .. import runtime
from ..errors import BAD_REQUEST, BackendError
from ..system.info import gpu_memory_mb
from .plan_inputs import (
    parse_model_id,
    parse_number,
    parse_output,
    parse_size,
    parse_streams,
    parse_tile,
    preload_libraries,
    require_binaries,
    require_plugin,
    require_source,
    resolve_face_model,
    resolve_inference,
)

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


def build_plan(spec: dict[str, Any]) -> dict[str, Any]:
    """The plan a job runs on. Raises BackendError for anything the job needs and lacks."""
    job_id = spec.get("id")
    source = require_source(spec)
    steps = spec.get("steps")

    if not isinstance(job_id, str) or job_id == "":
        raise BackendError(BAD_REQUEST, "The job has no id")

    if not isinstance(steps, list) or not steps:
        raise BackendError(BAD_REQUEST, "The job has no steps")

    plugins = reader()
    memory = gpu_memory_mb()

    return {
        "jobId": job_id,
        "source": str(source),
        "range": _range(spec.get("preview")),
        "output": parse_output(spec.get("output"), source),
        "steps": [_step(step, index, memory) for index, step in enumerate(steps)],
        "gpu": {"memoryMb": memory},
        "plugins": plugins,
        "preload": preload_libraries(),
    }


def reader() -> dict[str, str]:
    """What any render needs of the runtime before its first frame: the two binaries, and the
    plugin that reads the video."""
    require_binaries()
    return {"lsmas": require_plugin("LSMASHSource.dll", "the runtime has no source reader:")}


def _range(preview: Any) -> list[int] | None:
    """The stretch a preview renders, `[start, end)` in source frames; None for a whole job."""
    if preview is None:
        return None

    start = preview.get("start") if isinstance(preview, dict) else None
    end = preview.get("end") if isinstance(preview, dict) else None

    if not isinstance(start, int) or not isinstance(end, int) or start < 0 or end <= start:
        raise BackendError(BAD_REQUEST, "The preview range is not a stretch of frames")

    return [start, end]


def _step(step: Any, index: int, memory: int | None) -> dict[str, Any]:
    label = f"Step {index + 1}"

    if not isinstance(step, dict):
        raise BackendError(BAD_REQUEST, f"{label} is not a step")

    kind = step.get("kind")

    if kind == "upscale":
        return _upscale(step, label, memory)

    if kind == "interpolate":
        return _interpolate(step, label, memory)

    if kind == "restore":
        return _restore(step, label, memory)

    raise BackendError(BAD_REQUEST, f"{label} has an unknown kind: {kind!r}")


def _resolved(model_id: str, label: str, memory: int | None) -> dict[str, Any]:
    """The model's inference, told the card it will run on: it takes the streams that fit on it."""
    return {**resolve_inference(model_id, label), "memoryMb": memory}


def _upscale(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
    tile = parse_tile(step.get("tileSize"), label) if step.get("tiling") else None
    model_id = parse_model_id(step, label)

    return {
        "kind": "upscale",
        "model": model_id,
        "inference": _resolved(model_id, label, memory),
        "target": parse_size(step.get("size"), label),
        "tile": list(tile) if tile is not None else None,
        "streams": parse_streams(step, label),
    }


def _interpolate(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
    multiplier = step.get("multiplier", 2)
    if multiplier not in MULTIPLIERS:
        raise BackendError(BAD_REQUEST, f"{label}: the multiplier must be 2, 3 or 4")

    scene = bool(step.get("sceneDetection", False))
    misc = runtime.plugin_path("misc.dll")
    if scene and not misc.exists():
        scene = False  # interpolated cuts are the price; the job still runs

    model_id = parse_model_id(step, label)

    return {
        "kind": "interpolate",
        "model": model_id,
        "inference": _resolved(model_id, label, memory),
        "multiplier": multiplier,
        "sceneDetection": scene,
        "sceneThreshold": parse_number(
            step.get("sceneThreshold", 0.18), "sceneThreshold", label, (0.05, 1)
        ),
        "misc": str(misc),
        "streams": parse_streams(step, label),
    }


def _restore(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
    enabled = [mode for mode in RESTORE_MODES if _enabled(step, mode)]

    if not enabled:
        raise BackendError(
            BAD_REQUEST, f"{label}: the restore step has no mode enabled — nothing to do"
        )

    plugins = {
        key: require_plugin(dll, f"{label}: {mode} needs")
        for mode, (key, dll) in RESTORE_PLUGINS.items()
        if mode in enabled
    }

    return {
        "kind": "restore",
        "deband": _mode(step, "deband", {"range": 15, "y": 64, "cb": 64, "cr": 64}, label),
        "temporal": _mode(step, "temporal", {"thsad": 400, "blockSize": 16}, label),
        "denoise": _denoise(step, label, memory),
        "spatial": _mode(step, "spatial", {"sigma": 2, "blockSize": 16}, label),
        "sharpen": _mode(step, "sharpen", {"strength": 0.4}, label),
        "grain": _mode(step, "grain", {"strength": 4, "seed": 1}, label),
        "faces": _faces(step, label),
        "plugins": plugins,
    }


def _denoise(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
    if not _enabled(step, "denoiseML"):
        return {"enabled": False}

    if not step.get("model"):
        raise BackendError(BAD_REQUEST, f"{label}: ML denoise is on but names no model")

    return {
        "enabled": True,
        "sigma": parse_number(
            step["denoiseML"].get("sigma", 15), "denoiseML.sigma", label, (1, 100)
        ),
        "inference": _resolved(step["model"], label, memory),
        "streams": parse_streams(step, label),
    }


def _faces(step: dict[str, Any], label: str) -> dict[str, Any]:
    if not _enabled(step, "faces"):
        return {"enabled": False}

    config = step["faces"]
    require_plugin("vstrt_rtx.dll", f"{label}: faces need TensorRT, and")
    fidelity = parse_number(config.get("fidelity", 0.5), "faces.fidelity", label, (0, 1))
    preset = min(FIDELITY_PRESETS, key=lambda value: abs(value - fidelity))

    return {
        "enabled": True,
        "maxFaces": int(parse_number(config.get("maxFaces", 4), "faces.maxFaces", label, (1, 8))),
        "det": resolve_face_model("yunet-merged", "yunet-merged.onnx", "640x640"),
        "face": resolve_face_model(
            f"codeformer-{FIDELITY_PRESETS[preset]}",
            f"codeformer-{FIDELITY_PRESETS[preset]}-1out.onnx",
            "512x512",
        ),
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
            key: type(default)(parse_number(config.get(key, default), f"{mode}.{key}", label))
            for key, default in defaults.items()
        },
    }
