"""Job execution. One job = one spec = one streaming pipeline.

Interface: `run(spec, emit)` blocking; `cancel(job_id)` flags a running job.
The runner composes scripts, engine resolution and the encode stream; progress
is parsed from the pipeline's stderr and reduced to protocol events. Video
frames never cross this layer — only metrics."""

from __future__ import annotations

import os
import re
import subprocess
import threading
import time
from pathlib import Path

from ..protocol import DoneEvent, LogEvent, ProgressEvent
from ..pipeline.encode.ffmpeg import output_plan, stream_command
from ..pipeline.interpolate.trt import write_script as write_vfi_script
from ..pipeline.upscale.trt import temp_dir, write_script as write_upscale_script

_PROGRESS_RE = re.compile(r"Frame:\s+(\d+)\s+/\s+(\d+)\s+\((\d+(?:\.\d+)?)\s+fps\)")
_CANCELLED: set[str] = set()
_cancel_lock = threading.Lock()


def cancel(job_id: str) -> None:
    with _cancel_lock:
        _CANCELLED.add(job_id)


def _is_cancelled(job_id: str) -> bool:
    with _cancel_lock:
        return job_id in _CANCELLED


def run(spec: dict, emit) -> None:
    """Execute one job to completion, emitting protocol events on the way."""
    job_id: str = spec["id"]
    try:
        steps = spec["steps"]
        if len(steps) != 1:
            raise ValueError("Chained steps arrive with the pipeline phase — one step for now")

        script = _script_for(spec, steps[0])
        out = _output_path(spec)
        plan = output_plan(
            container=spec["output"].get("container", "mkv"),
            video_codec=spec["output"].get("videoCodec", "auto"),
            quality=int(spec["output"].get("quality", 18)),
            bit_depth=spec["output"].get("bitDepth", "8"),
            hardware=bool(spec["output"].get("hardwareEncoder", True)),
        )

        _stream(job_id, stream_command(script, out, plan), emit)
        emit(DoneEvent(job_id=job_id, ok=True))
    except Exception as error:  # noqa: BLE001 — the seam converts everything to protocol
        emit(DoneEvent(job_id=job_id, ok=False, error=str(error)))


def _script_for(spec: dict, step: dict) -> Path:
    tmp = temp_dir() / spec["id"]
    cfg: dict = {
        "file": spec["inputPath"],
        "engine": _resolve_engine(step["model"]),
        "streams": step.get("numStreams", 4),
        "frameskip": step.get("frameskip", False),
        "tiling": step.get("tiling", False),
    }
    if step["kind"] == "upscale":
        cfg["tileHeight"] = 1024
        cfg["tileWidth"] = 1024
        return write_upscale_script(tmp, cfg)

    if step["kind"] == "interpolate":
        cfg["sceneDetection"] = step.get("sceneDetection", True)
        cfg["sceneThreshold"] = step.get("sceneThreshold", 0.18)
        cfg["multiplier"] = step.get("multiplier", 2)
        return write_vfi_script(tmp, cfg)

    raise ValueError(f"Unsupported step kind: {step['kind']}")


def _resolve_engine(model_id: str) -> str:
    """Engine cache first; fall back to the ONNX in the models dir.

    The engine binary is GPU-specific — `engine.build` compiles it ahead of
    time, `job.run` refuses to infer without one (or without the source ONNX).
    """
    from ..pipeline.engines.builder import engine_path

    cached = engine_path(model_id, fp16=True, max_shape="1920x1080")
    if cached.exists():
        return str(cached)

    onnx = Path(os.environ.get("ENHANCR_MODELS_DIR", ".")) / f"{model_id}.onnx"
    if onnx.exists():
        return str(onnx)

    raise FileNotFoundError(
        f"No engine or ONNX for '{model_id}' — install the model or run engine.build"
    )


def _output_path(spec: dict) -> Path:
    source = Path(spec["inputPath"])
    directory = spec["output"].get("directory")
    target_dir = Path(directory) if directory else source.parent
    return target_dir / f"{source.stem}_enhancr.{spec['output'].get('container', 'mkv')}"


def _stream(job_id: str, command: list[str], emit) -> None:
    started = time.monotonic()
    proc = subprocess.Popen(
        command[0],
        shell=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )

    assert proc.stderr is not None
    for line in proc.stderr:
        text = line.strip()
        if text == "":
            continue
        emit(LogEvent(job_id=job_id, line=text))

        match = _PROGRESS_RE.search(text)
        if match:
            frame = int(match.group(1))
            total = int(match.group(2))
            fps = float(match.group(3))
            elapsed = max(time.monotonic() - started, 1e-6)
            eta = _eta_seconds(frame, total, fps, elapsed)
            emit(ProgressEvent(job_id=job_id, frame=frame, total_frames=total, fps=fps,
                               eta_seconds=eta))

        if _is_cancelled(job_id):
            proc.kill()
            raise RuntimeError("Job cancelled")

    code = proc.wait()
    if code != 0:
        raise RuntimeError(f"Pipeline exited with code {code}")
    if _is_cancelled(job_id):
        raise RuntimeError("Job cancelled")


def _eta_seconds(frame: int, total: int, fps: float, elapsed: float) -> float | None:
    """Metered fps when the first frames skew the average; raw fps after that."""
    if total <= frame or fps <= 0:
        return None
    if frame < 24:
        measured = frame / elapsed
        if measured <= 0:
            return None
        return (total - frame) / measured
    return (total - frame) / fps
