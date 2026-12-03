"""Model catalog — the table that powers `models.list`.

Open by design, like the original app: any `.onnx` file the user drops in
the models directory shows up and runs. The curated table says which models
are the best at what — the ones a new step starts from — and gives each its
short name; everything else is catalogued from its filename. `installed`
says the ONNX is on disk; `engineReady` says a TensorRT engine compiled for
this machine is.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .. import runtime
from ..engines.builder import resolve_engine

# `4x-AnimeSharp`, `RealESRGAN_x4`, `2x_Nome`, `up2x-…`, `…-xsx2`, `scale2.0x`
_SCALE_RE = re.compile(
    r"(?:^|[x_-])(\d)x|xsx(\d)|scale(\d+)|up(\d+)x|[x_-]x(\d+)",
    re.IGNORECASE,
)

# Architectures that only clean a picture, and waifu2x's denoise-only `noise0_model`.
_DENOISE_RE = re.compile(r"drunet|scunet|nafnet|restormer|denoise|noise\d", re.IGNORECASE)


@dataclass(frozen=True)
class ModelInfo:
    id: str
    name: str  # the short name shown beside what the model is for
    category: str  # upscale | interpolate | restore
    use: str | None  # what the catalog recommends it for, as the interface words it
    recommended: bool  # in the short list a new step starts from
    license: str
    description: str
    scale: int | None  # upscale factor when known
    file: str  # filename inside the models directory

    def as_json(self, size_mb: float | None, engine_ready: bool) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "use": self.use,
            "recommended": self.recommended,
            "license": self.license,
            "description": self.description,
            "scale": self.scale,
            "engineReady": engine_ready,
            "installed": size_mb is not None,
            "sizeMb": size_mb,
        }


# The recommended ones lead their kind: that is the order a menu shows them in.
CATALOG: tuple[ModelInfo, ...] = (
    ModelInfo(
        id="2x-LiveActionV1",
        name="LiveActionV1",
        category="upscale",
        use="liveAction",
        recommended=True,
        license="CC BY-NC-SA 4.0",
        description="Fast 2× SPAN upscaler for real-life film and digital video — "
        "sharpens detail without over-smoothing faces.",
        scale=2,
        file="2x-LiveActionV1.onnx",
    ),
    ModelInfo(
        id="2x-AnimeSharpV4-Fast",
        name="AnimeSharpV4 Fast",
        category="upscale",
        use="animation",
        recommended=True,
        license="CC BY-NC-SA 4.0",
        description="Fast, faithful 2× upscaler for anime and drawings.",
        scale=2,
        file="2x-AnimeSharpV4-Fast.onnx",
    ),
    ModelInfo(
        id="rife-4.26",
        name="RIFE 4.26",
        category="interpolate",
        use="anyVideo",
        recommended=True,
        license="MIT",
        description="Latest Practical-RIFE frame interpolation — fast, clean motion.",
        scale=None,
        file="rife_v4.26.onnx",
    ),
    ModelInfo(
        id="dpir",
        name="DRUNet",
        category="restore",
        use="colorVideo",
        recommended=True,
        license="Apache-2.0",
        description=(
            "Blind denoiser with adjustable strength — cleans noise while preserving edges "
            "and texture."
        ),
        scale=None,
        file="drunet_color.onnx",
    ),
    ModelInfo(
        id="drunet_deblocking",
        name="DRUNet Deblock",
        category="restore",
        use="compression",
        recommended=True,
        license="Apache-2.0",
        description="Removes compression blocking and banding from low-bitrate video.",
        scale=None,
        file="drunet_deblocking_color.onnx",
    ),
    ModelInfo(
        id="drunet_gray",
        name="DRUNet",
        category="restore",
        use="monochromeVideo",
        recommended=True,
        license="Apache-2.0",
        description="Blind denoiser for black-and-white or low-chroma video.",
        scale=None,
        file="drunet_gray.onnx",
    ),
)

_SEEN = frozenset(Path(model.file).stem for model in CATALOG)


def model_file(model_id: str) -> Path:
    """Resolve a model id to its ONNX: curated mapping or `<id>.onnx`."""
    known = next((model for model in CATALOG if model.id == model_id), None)
    name = known.file if known else f"{model_id}.onnx"

    return runtime.models_dir() / name


def model_scale(model_id: str) -> int | None:
    """A model's upscale factor: the curated one, else read from its filename, else unknown."""
    known = next((model for model in CATALOG if model.id == model_id), None)
    if known is not None:
        return known.scale

    match = _SCALE_RE.search(model_id)
    if match:
        for group in match.groups():
            if group:
                return int(group)

    return None


def model_category(model_id: str) -> str:
    """Category read from a model's filename; a named scale always indicates upscaling."""
    lowered = model_id.lower()

    if "rife" in lowered or "gmfss" in lowered:
        return "interpolate"

    if _SCALE_RE.search(model_id) is None and _DENOISE_RE.search(lowered):
        return "restore"

    return "upscale"


def list_models() -> list[dict[str, Any]]:
    """The catalog with the recommended models first, then whatever else the folder holds."""
    models_dir = runtime.models_dir()
    curated = [
        model.as_json(_size(models_dir / model.file), resolve_engine(model.id) is not None)
        for model in CATALOG
    ]
    added = (
        [_user_entry(path) for path in sorted(models_dir.glob("*.onnx")) if path.stem not in _SEEN]
        if models_dir.exists()
        else []
    )

    # A stable sort keeps the catalog's own order inside each half.
    return sorted(curated + added, key=lambda model: not model["recommended"])


def _size(path: Path) -> float | None:
    return path.stat().st_size / 1e6 if path.exists() else None


def _user_entry(path: Path) -> dict[str, Any]:
    """A model the user added: catalogued from its filename alone."""
    stem = path.stem

    return {
        "id": stem,
        "name": stem,
        "category": model_category(stem),
        "use": None,
        "recommended": False,
        "license": "Custom",
        "description": "Added by the user (ONNX in the models folder).",
        "scale": model_scale(stem),
        "engineReady": resolve_engine(stem) is not None,
        "installed": True,
        "sizeMb": path.stat().st_size / 1e6,
    }
