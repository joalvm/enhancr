"""Runtime layout: where binaries, plugins, models and engines live.

`ENHANCR_HOME` is the single root the desktop app points the backend at —
inside it: `bin/` (ffmpeg, ffprobe, the TensorRT builder), `vs-portable/`
(VSPipe with its own embedded Python), `plugins/` (VapourSynth plugin DLLs),
`models/` (ONNX files, user-extensible) and `engines/` (compiled TensorRT
engines). Everything derives from here.
"""

from __future__ import annotations

import os
from pathlib import Path


def home() -> Path:
    root = os.environ.get("ENHANCR_HOME")
    return Path(root) if root else Path.home() / ".enhancr"


def bin_dir() -> Path:
    return home() / "bin"


def plugins_dir() -> Path:
    return home() / "plugins"


def models_dir() -> Path:
    return home() / "models"


def engines_dir() -> Path:
    return home() / "engines"


def ffmpeg_path() -> Path:
    return bin_dir() / "ffmpeg.exe"


def ffprobe_path() -> Path:
    return bin_dir() / "ffprobe.exe"


def trtexec_path() -> Path | None:
    """Engine builder binary. tensorrt_rtx matches the TRT-RTX runtime the
    v16.4 plugins link — plain trtexec builds engines that runtime rejects."""
    for name in ("tensorrt_rtx.exe", "trtexec.exe"):
        candidate = bin_dir() / name
        if candidate.exists():
            return candidate

    return None


def vspipe_path() -> Path:
    """VSPipe lives in the portable VapourSynth runtime, which carries its own
    embedded python and the matching core (the API-3 plugins need an R72-era
    core — the newest wheels dropped that ABI)."""
    return home() / "vs-portable" / "VSPipe.exe"


def plugin_path(name: str) -> Path:
    return plugins_dir() / name


def engine_env(base: dict[str, str] | None = None) -> dict[str, str]:
    """Environment for spawned processes: plugin dirs first on PATH so
    runtime DLLs resolve next to their plugin — the top dir (DirectML,
    onnxruntime, the classic `_10` TRT family) plus the TRT-RTX subdir, which
    carries the `nvinfer_11` runtime the v16.4 plugins and the tensorrt_rtx
    builder link against."""
    env = dict(base if base is not None else os.environ)
    dirs = [str(plugins_dir()), str(plugins_dir() / "vsmlrt-cuda")]
    existing = [d for d in dirs if Path(d).exists()]
    env["PATH"] = f"{os.pathsep.join(existing)}{os.pathsep}{env.get('PATH', '')}"
    return env
