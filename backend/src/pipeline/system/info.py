"""Hardware discovery and where the runtime lives. GPU detection via nvidia-smi
when present; graceful unknown otherwise. The desktop app renders a
placeholder for every null."""

from __future__ import annotations

import os
import platform
import subprocess
import sys
from dataclasses import dataclass
from typing import Any

_NVIDIA_QUERY = "name,memory.total,driver_version"


@dataclass(frozen=True)
class Gpu:
    vendor: str
    name: str
    vram_mb: int | None
    driver_version: str | None

    def as_json(self) -> dict[str, Any]:
        return {
            "vendor": self.vendor,
            "name": self.name,
            "vramMb": self.vram_mb,
            "driverVersion": self.driver_version,
        }


def _detect_nvidia() -> Gpu | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", f"--query-gpu={_NVIDIA_QUERY}", "--format=csv,noheader,nounits"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None

    line = out.stdout.strip().splitlines()[0] if out.stdout.strip() else ""
    if line == "":
        return None

    parts = [p.strip() for p in line.split(",")]
    if len(parts) < 3:
        return None

    # The number comes first, whatever unit a driver adds after it («8192 MiB»).
    memory = parts[1].split(" ")[0]
    vram = int(memory) if memory.isdigit() else None
    return Gpu(
        vendor="nvidia",
        name=parts[0],
        vram_mb=vram,
        driver_version=parts[2],
    )


def _fallback_gpu() -> Gpu:
    return Gpu(
        vendor="unknown",
        name=platform.processor() or "GPU",
        vram_mb=None,
        driver_version=None,
    )


def gpu_memory_mb() -> int | None:
    """The graphics card's own memory in MB, when the card says it."""
    gpu = _detect_nvidia()

    return None if gpu is None else gpu.vram_mb


def system_info() -> dict[str, Any]:
    from .. import runtime

    ffmpeg = runtime.ffmpeg_path()
    vspipe = runtime.vspipe_path()
    models = runtime.models_dir()
    gpus = [_detect_nvidia() or _fallback_gpu()]

    return {
        "os": platform.system().lower().replace("darwin", "macos"),
        "cpuModel": platform.processor() or platform.machine(),
        "cpuThreads": os.cpu_count() or 1,
        "ramMb": None,
        "gpus": [gpu.as_json() for gpu in gpus],
        "pythonEnvPath": sys.prefix,
        "ffmpegPath": str(ffmpeg) if ffmpeg.exists() else None,
        "vsPipePath": str(vspipe) if vspipe.exists() else None,
        "modelsDir": str(models) if models.exists() else None,
    }
