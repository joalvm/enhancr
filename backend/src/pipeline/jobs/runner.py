"""Job execution. One job = one spec = one streaming pipeline.

Interface: `run(spec, emit)` blocking; `cancel(job_id)` flags a running job.
The runner composes scripts, engine resolution and the encode stream; progress
is parsed from the pipeline's stderr and reduced to protocol events. Video
frames never cross this layer — only metrics."""

from __future__ import annotations

import re
import subprocess
import threading
import time
from pathlib import Path

from .. import runtime
from ..protocol import DoneEvent, LogEvent, ProgressEvent
from ..pipeline.encode.ffmpeg import output_plan, stream_command
from ..pipeline.interpolate.trt import write_script as write_vfi_script
from ..pipeline.restore.restore import write_script as write_restore_script
from ..pipeline.upscale.trt import temp_dir, write_script as write_upscale_script

_PROGRESS_RE = re.compile(r"Frame:\s+(\d+)\s+/\s+(\d+)\s+\((\d+(?:\.\d+)?)\s+fps\)")
_CANCELLED: set[str] = set()
_cancel_lock = threading.Lock()

# Step backend (contracts enum) → vs-mlrt plugin namespace + DLL name.
# v16.4 plugin namespaces: TRT-RTX is `trt_rtx`, OpenVINO `ov`, ORT `ort`.
_BACKENDS: dict[str, tuple[str, str]] = {
    "tensorrt": ("trt_rtx", "vstrt_rtx.dll"),
    "tensorrt-rtx": ("trt_rtx", "vstrt_rtx.dll"),
    "directml": ("ov", "vsov.dll"),
    "ort": ("ort", "vsort.dll"),
    "ncnn": ("ncnn", "vsncnn.dll"),
}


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

        if steps[0].get("frameskip"):
            emit(LogEvent(job_id=job_id, line="frameskip deferred — VMAF plugin pending"))
        if steps[0]["kind"] == "interpolate" and steps[0].get("sceneDetection") \
                and not runtime.plugin_path("misc.dll").exists():
            emit(LogEvent(job_id=job_id, line="scene detection off — misc plugin missing"))

        script = _script_for(spec, steps[0])
        out = _output_path(spec)
        out.parent.mkdir(parents=True, exist_ok=True)  # ffmpeg won't create the folder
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
        "lsmas": str(runtime.plugin_path("LSMASHSource.dll")),
        "streams": step.get("numStreams", 4),
    }
    if step["kind"] == "upscale":
        from ..models.catalog import native_scale

        backend, model, fp16 = _resolve_model(step["model"], step.get("backend"))
        namespace, plugin_dll = _BACKENDS[backend]
        cfg.update(model=str(model), namespace=namespace, plugin=str(runtime.plugin_path(plugin_dll)), fp16=fp16)
        cfg["scale"] = native_scale(step["model"])
        cfg["tiling"] = bool(step.get("tiling", False))
        cfg["tileHeight"] = 1024
        cfg["tileWidth"] = 1024
        return write_upscale_script(tmp, cfg)

    if step["kind"] == "interpolate":
        backend, model, fp16 = _resolve_model(step["model"], step.get("backend"))
        namespace, plugin_dll = _BACKENDS[backend]
        cfg.update(model=str(model), namespace=namespace, plugin=str(runtime.plugin_path(plugin_dll)), fp16=fp16)
        misc = runtime.plugin_path("misc.dll").exists()
        cfg["sceneDetection"] = bool(step.get("sceneDetection", True)) and misc
        cfg["misc"] = str(runtime.plugin_path("misc.dll"))
        cfg["sceneThreshold"] = step.get("sceneThreshold", 0.18)
        cfg["multiplier"] = step.get("multiplier", 2)
        return write_vfi_script(tmp, cfg)

    if step["kind"] == "restore":
        return _restore_script(tmp, spec, step)

    raise ValueError(f"Unsupported step kind: {step['kind']}")


_RESTORE_PLUGINS = {
    # mode name → plugin dll the mode needs (None-checked at build time)
    "deband": "neo-f3kdb.dll",
    "temporal": "neo-mv.dll",
    "spatial": "neo-fft3d.dll",
    "sharpen": "akarin.dll",
    "grain": "AddGrain.dll",
}
_RESTORE_MODES = ("deband", "temporal", "denoiseML", "spatial", "sharpen", "grain")

_FIDELITY_TAGS = {0.2: "w02", 0.5: "w05", 0.7: "w07"}


def _face_engine(model_id: str, onnx_name: str, fp16: bool, shape: str) -> Path:
    """Face engines run through the same TensorRT cache as every other step —
    compile on first use, reuse after."""
    from ..pipeline.engines.builder import build_engine, engine_path

    cached = engine_path(model_id, fp16, shape)
    if cached.exists():
        return cached
    return build_engine(runtime.models_dir() / "faces" / onnx_name, model_id, fp16, shape)


def _restore_script(tmp: Path, spec: dict, step: dict) -> Path:
    """Compose the restore config: every enabled mode checked up front, ML
    denoise resolved like any other inference step."""
    missing = [
        dll
        for mode, dll in _RESTORE_PLUGINS.items()
        if step.get(mode, {}).get("enabled") and not runtime.plugin_path(dll).exists()
    ]
    if step.get("faces", {}).get("enabled") and not runtime.plugin_path("vstrt_rtx.dll").exists():
        missing.append("vstrt_rtx.dll")
    if missing:
        raise FileNotFoundError(
            f"restore needs {missing} — install them into the runtime plugins directory")

    denoise: dict = {"enabled": False}
    if step.get("denoiseML", {}).get("enabled"):
        if not step.get("model"):
            raise ValueError("ML denoise enabled without a model")
        backend, model, fp16 = _resolve_model(step["model"], step.get("backend"))
        namespace, plugin_dll = _BACKENDS[backend]
        denoise = {
            "enabled": True,
            "sigma": float(step["denoiseML"].get("sigma", 15)),
            "model": str(model),
            "namespace": namespace,
            "plugin": str(runtime.plugin_path(plugin_dll)),
            "fp16": fp16,
            "streams": step.get("numStreams", 4),
        }

    # faces: fixed YuNet detector + one CodeFormer engine per fidelity preset
    faces: dict = {"enabled": False}
    fstep = step.get("faces", {})
    if fstep.get("enabled"):
        fidelity = float(fstep.get("fidelity", 0.5))
        tag = _FIDELITY_TAGS[min(_FIDELITY_TAGS, key=lambda c: abs(c - fidelity))]
        namespace, plugin_dll = _BACKENDS["tensorrt-rtx"]
        faces = {
            "enabled": True,
            "detEngine": str(_face_engine("yunet-merged", "yunet-merged.onnx", True, "640x640")),
            "faceEngine": str(_face_engine(f"codeformer-{tag}", f"codeformer-{tag}-1out.onnx", True, "512x512")),
            "plugin": str(runtime.plugin_path(plugin_dll)),
            "namespace": namespace,
            "maxFaces": int(fstep.get("maxFaces", 4)),
            "streams": step.get("numStreams", 4),
        }

    enabled = [mode for mode in _RESTORE_MODES if step.get(mode, {}).get("enabled")]
    if not enabled and not faces["enabled"]:
        raise ValueError("restore step has no enabled modes — nothing to do")

    cfg: dict = {
        "file": spec["inputPath"],
        "lsmas": str(runtime.plugin_path("LSMASHSource.dll")),
        "plugins": {
            "f3kdb": str(runtime.plugin_path("neo-f3kdb.dll")),
            "mv": str(runtime.plugin_path("neo-mv.dll")),
            "fft3d": str(runtime.plugin_path("neo-fft3d.dll")),
            "fftw": str(runtime.plugin_path("libfftw3f-3.dll")),
            "akarin": str(runtime.plugin_path("akarin.dll")),
            "grain": str(runtime.plugin_path("AddGrain.dll")),
        },
        "deband": step.get("deband", {"enabled": False}),
        "temporal": step.get("temporal", {"enabled": False}),
        "denoise": denoise,
        "spatial": step.get("spatial", {"enabled": False}),
        "sharpen": step.get("sharpen", {"enabled": False}),
        "grain": step.get("grain", {"enabled": False}),
        "faces": faces,
    }
    return write_restore_script(tmp, cfg)


def _resolve_model(model_id: str, backend: str | None) -> tuple[str, Path, bool]:
    """TensorRT engine first; a plain ONNX in the models dir otherwise.

    The engine binary is GPU-specific — `engine.build` compiles it ahead of
    time. Without one, any ONNX dropped in `models/` (user-extensible) still
    runs through DirectML, just slower. Returns (backend, model path, fp16).
    """
    from ..models.catalog import model_file
    from ..pipeline.engines.builder import resolve_engine

    # Generous square ceiling: a user's video can be any aspect ratio or
    # size — portrait swaps H and W (a landscape-only profile rejects it:
    # "no valid optimization profile found"). Engines build at the biggest
    # ceiling whose build context fits VRAM (see CEILING_LADDER); tactics
    # tune to the 1080p-class opt and runtime VRAM scales with the frame.
    cached = resolve_engine(model_id, fp16=True)
    if cached is not None:
        # TRT-RTX engines carry the model's own fp32 IO — the runtime chooses
        # internal precision, so the script feeds RGBS regardless of the name.
        return "tensorrt", cached, False

    onnx = model_file(model_id)
    if not onnx.exists():
        raise FileNotFoundError(
            f"No engine or ONNX for '{model_id}' — install the model or run engine.build")

    chosen = backend if backend in _BACKENDS else "directml"
    if chosen.startswith("tensorrt"):
        chosen = "directml"  # no engine yet — fall back, never block on compilation
    return chosen, onnx, False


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
        env=runtime.engine_env(),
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
