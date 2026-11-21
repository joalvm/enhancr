"""Model catalog — the table that powers `models.list`.

Open by design, like the original app: any `.onnx` file the user drops in the
models directory shows up and runs. Curated entries add metadata (name,
architecture, license) for models we know; everything else is catalogued from
the filename. `installed` reflects whether the ONNX (or a compiled engine)
is actually on disk.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from .. import runtime

_SCALE_RE = re.compile(r"(?:xsx|scale|^up|_up)?(\d)x|xsx(\d)|scale(\d)", re.IGNORECASE)


@dataclass(frozen=True)
class ModelInfo:
    id: str
    name: str
    architecture: str
    category: str  # upscale | interpolate | restore
    license: str
    description: str
    backends: tuple[str, ...]
    recommended_for: tuple[str, ...]
    file: str  # filename inside the models directory

    def as_json(self, size_mb: float | None) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "architecture": self.architecture,
            "category": self.category,
            "license": self.license,
            "description": self.description,
            "backends": list(self.backends),
            "recommendedFor": list(self.recommended_for),
            "installed": size_mb is not None,
            "sizeMb": size_mb,
        }


CATALOG: tuple[ModelInfo, ...] = (
    ModelInfo(
        id="realesr-animevideov3",
        name="RealESRGAN · anime video v3",
        architecture="CompactSR",
        category="upscale",
        license="BSD-3",
        description="The fastest anime video upscaler — realtime class, tiny engine.",
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml"),
        recommended_for=("anime",),
        file="realesr-animevideov3.onnx",
    ),
    ModelInfo(
        id="realesrgan-animevideo-x2",
        name="RealESRGAN · anime video 2x",
        architecture="SRVGGNet",
        category="upscale",
        license="BSD-3",
        description="The classic anime video model — small, proven, still solid.",
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml"),
        recommended_for=("anime", "general"),
        file="RealESRGANv2-animevideo-xsx2.onnx",
    ),
    ModelInfo(
        id="realesrgan-animevideo-x4",
        name="RealESRGAN · anime video 4x",
        architecture="SRVGGNet",
        category="upscale",
        license="BSD-3",
        description="4x variant of the classic anime video model.",
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml"),
        recommended_for=("anime",),
        file="RealESRGANv2-animevideo-xsx4.onnx",
    ),
    ModelInfo(
        id="rife-4.10",
        name="RIFE 4.10",
        architecture="IFNet",
        category="interpolate",
        license="MIT",
        description="Practical-RIFE frame interpolation — fast, general purpose.",
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml"),
        recommended_for=("general", "anime"),
        file="rife_v4.10.onnx",
    ),
    ModelInfo(
        id="dpir",
        name="DPIR · denoise",
        architecture="DRUNet prior",
        category="restore",
        license="Apache-2.0",
        description="Plug-and-play denoising with an unfolding prior.",
        backends=("tensorrt", "directml"),
        recommended_for=("general",),
        file="drunet_color.onnx",
    ),
    ModelInfo(
        id="drunet_gray",
        name="DPIR · grayscale",
        architecture="DRUNet prior",
        category="restore",
        license="Apache-2.0",
        description="Blind denoiser prior for monochrome or low-chroma noise.",
        backends=("tensorrt", "directml"),
        recommended_for=("general",),
        file="drunet_gray.onnx",
    ),
)


def native_scale(model_id: str) -> int:
    """Scale inferred from the model filename — the plugin needs the exact
    ratio the network outputs; a mismatch means wrong-sized frames."""
    match = _SCALE_RE.search(model_id)
    if match:
        for group in match.groups():
            if group:
                return int(group)
    return 4


def model_file(model_id: str) -> Path:
    """Resolve a model id to its ONNX: curated mapping or `<id>.onnx`."""
    known = next((m for m in CATALOG if m.id == model_id), None)
    name = known.file if known else f"{model_id}.onnx"
    return runtime.models_dir() / name


def list_models() -> list[dict]:
    models_dir = runtime.models_dir()
    result: list[dict] = []
    seen: set[str] = set()

    for model in CATALOG:
        path = models_dir / model.file
        size = path.stat().st_size / 1e6 if path.exists() else None
        seen.add(Path(model.file).stem)
        result.append(model.as_json(size))

    if models_dir.exists():
        for path in sorted(models_dir.glob("*.onnx")):
            stem = path.stem
            if stem in seen:
                continue
            seen.add(stem)
            result.append(_dynamic_entry(stem, path.stat().st_size / 1e6))

    return result


def _dynamic_entry(stem: str, size_mb: float) -> dict:
    """A user-added model: catalogue it from the filename alone."""
    lowered = stem.lower()
    category = "interpolate" if ("rife" in lowered or "gmfss" in lowered) else "upscale"
    return {
        "id": stem,
        "name": stem,
        "architecture": "desconocida",
        "category": category,
        "license": "custom",
        "description": "Modelo añadido por el usuario (ONNX en el directorio de modelos).",
        "backends": ["tensorrt", "directml", "ncnn", "ort"],
        "recommendedFor": [],
        "installed": True,
        "sizeMb": size_mb,
    }
