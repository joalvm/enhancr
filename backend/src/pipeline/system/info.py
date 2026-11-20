"""Hardware discovery. GPU detection via nvidia-smi when present; graceful
unknown otherwise. The desktop app renders placeholders for every null."""

from __future__ import annotations

import os
import platform
import subprocess
import sys
from dataclasses import dataclass

_NVIDIA_QUERY = "name,memory.total,driver_version"


@dataclass(frozen=True)
class Gpu:
    vendor: str
    name: str
    vram_mb: int | None
    driver_version: str | None
    backends: tuple[str, ...]

    def as_json(self) -> dict:
        return {
            "vendor": self.vendor,
            "name": self.name,
            "vramMb": self.vram_mb,
            "driverVersion": self.driver_version,
            "backends": list(self.backends),
        }


def _detect_nvidia() -> Gpu | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", f"--query-gpu={_NVIDIA_QUERY}", "--format=csv,noheader"],
            capture_output=True,
            text=True,
            timeout=5,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None

    line = out.stdout.strip().splitlines()[0] if out.stdout.strip() else ""
    if line == "":
        return None

    parts = [p.strip() for p in line.split(",")]
    if len(parts) < 3:
        return None

    vram = int(parts[1]) if parts[1].isdigit() else None
    return Gpu(
        vendor="nvidia",
        name=parts[0],
        vram_mb=vram,
        driver_version=parts[2],
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml", "pytorch"),
    )


def _fallback_gpu() -> Gpu:
    return Gpu(
        vendor="unknown",
        name=platform.processor() or "GPU",
        vram_mb=None,
        driver_version=None,
        backends=("ncnn", "directml"),
    )


def system_info() -> dict:
    from .. import runtime

    gpus = [_detect_nvidia() or _fallback_gpu()]
    ffmpeg = runtime.ffmpeg_path()
    vspipe = runtime.vspipe_path()
    return {
        "os": platform.system().lower().replace("darwin", "macos"),
        "cpuModel": platform.processor() or platform.machine(),
        "cpuThreads": os.cpu_count() or 1,
        "ramMb": None,
        "gpus": [gpu.as_json() for gpu in gpus],
        "pythonEnvPath": sys_prefix(),
        "ffmpegPath": str(ffmpeg) if ffmpeg.exists() else None,
        "vsPipePath": str(vspipe) if vspipe.exists() else None,
    }


def sys_prefix() -> str:
    return sys.prefix
