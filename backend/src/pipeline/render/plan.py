"""Turns a job spec into a render plan before a single frame is requested.

Every path resolved, every requirement checked: the runtime binaries, the
plugins each pass needs, the models and their engines. Reads the runtime
layout and the model cache, never a frame.
"""

from __future__ import annotations

from typing import Any

from .. import runtime
from ..errors import BAD_REQUEST, BackendError
from ..system.info import gpu_memory_mb
from . import enhance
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
    resolved_inference,
)

MULTIPLIERS = (2, 3, 4)

# The eight standalone passes in the order the video goes through them. The same tuple the
# contract exports; the fixed option-order case pins the two copies together.
OPTION_ORDER = (
    "deband",
    "temporal",
    "denoise",
    "spatial",
    "upscale",
    "sharpen",
    "grain",
    "interpolate",
)

# The legacy bundled restore step, as the modes chains saved it with. Only the expansion below
# reads it, and it stays whole on purpose: when `restore` leaves the contract, one deletion
# takes the tuple with it.
RESTORE_MODES = ("deband", "temporal", "denoiseML", "spatial", "sharpen", "grain")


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
        "steps": _steps(steps, memory),
        "gpu": {"memoryMb": memory},
        "plugins": plugins,
        "preload": preload_libraries(),
    }


def reader() -> dict[str, str]:
    """What any render needs of the runtime before its first frame: the two binaries, and the
    plugin that reads the video."""
    require_binaries()
    return {"lsmas": require_plugin("LSMASHSource.dll", "the runtime has no source reader:")}


def _steps(steps: list[Any], memory: int | None) -> list[dict[str, Any]]:
    """Every step planned, then put in the chain's own order — what arrived is a UI order."""
    planned: list[dict[str, Any]] = []

    for index, step in enumerate(steps):
        planned.extend(_step(step, index, memory))

    return sorted(planned, key=lambda step: OPTION_ORDER.index(step["kind"]))


def _range(preview: Any) -> list[int] | None:
    """The stretch a preview renders, `[start, end)` in source frames; None for a whole job."""
    if preview is None:
        return None

    start = preview.get("start") if isinstance(preview, dict) else None
    end = preview.get("end") if isinstance(preview, dict) else None

    if not isinstance(start, int) or not isinstance(end, int) or start < 0 or end <= start:
        raise BackendError(BAD_REQUEST, "The preview range is not a stretch of frames")

    return [start, end]


def _step(step: Any, index: int, memory: int | None) -> list[dict[str, Any]]:
    label = f"Step {index + 1}"

    if not isinstance(step, dict):
        raise BackendError(BAD_REQUEST, f"{label} is not a step")

    kind = step.get("kind")

    if kind == "upscale":
        return [_upscale(step, label, memory)]

    if kind == "interpolate":
        return [_interpolate(step, label, memory)]

    if kind == "restore":
        return _restore(step, label, memory)

    if isinstance(kind, str) and kind in enhance.BUILDERS:
        return [enhance.BUILDERS[kind](step, label, memory)]

    raise BackendError(BAD_REQUEST, f"{label} has an unknown kind: {kind!r}")


def _upscale(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
    tile = parse_tile(step.get("tileSize"), label) if step.get("tiling") else None
    model_id = parse_model_id(step, label)

    return {
        "kind": "upscale",
        "model": model_id,
        "inference": resolved_inference(model_id, label, memory),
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
        "inference": resolved_inference(model_id, label, memory),
        "multiplier": multiplier,
        "sceneDetection": scene,
        "sceneThreshold": parse_number(
            step.get("sceneThreshold", 0.18), "sceneThreshold", label, (0.05, 1)
        ),
        "misc": str(misc),
        "streams": parse_streams(step, label),
    }


def _restore(step: dict[str, Any], label: str, memory: int | None) -> list[dict[str, Any]]:
    """The legacy restore step as the standalone passes it has on, in the order they run.

    Kept whole and under one name so that, once `restore` leaves the contract, a single
    deletion takes this expansion, `RESTORE_MODES` and `_enabled` away together."""
    enabled = [mode for mode in RESTORE_MODES if _enabled(step, mode)]

    if not enabled:
        raise BackendError(
            BAD_REQUEST, f"{label}: the restore step has no mode enabled — nothing to do"
        )

    return [_restore_pass(step, mode, label, memory) for mode in enabled]


def _restore_pass(
    step: dict[str, Any], mode: str, label: str, memory: int | None
) -> dict[str, Any]:
    if mode == "denoiseML":
        # Only what the saved step carries: a missing stream count means the default, not none.
        config = {"model": step.get("model"), **step["denoiseML"]}

        if "numStreams" in step:
            config["numStreams"] = step["numStreams"]

        return enhance.denoise(config, label, memory)

    return enhance.BUILDERS[mode](step[mode], label, memory)


def _enabled(step: dict[str, Any], mode: str) -> bool:
    config = step.get(mode)
    return isinstance(config, dict) and bool(config.get("enabled"))
