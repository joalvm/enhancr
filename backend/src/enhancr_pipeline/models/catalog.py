"""Model catalog — the table that powers `models.list`.

Every model ships as ONNX and compiles to a per-GPU engine on first use.
IDs match the union in packages/contracts/src/job.ts exactly.
"""

from __future__ import annotations

from dataclasses import dataclass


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

    def as_json(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "architecture": self.architecture,
            "category": self.category,
            "license": self.license,
            "description": self.description,
            "backends": list(self.backends),
            "recommendedFor": list(self.recommended_for),
            "installed": True,
            "sizeMb": None,
        }


CATALOG: tuple[ModelInfo, ...] = (
    ModelInfo(
        id="span-anime",
        name="SPAN · anime",
        architecture="SPAN",
        category="upscale",
        license="MIT",
        description="Super pixel attention — best quality per speed ratio for anime footage.",
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml"),
        recommended_for=("anime",),
    ),
    ModelInfo(
        id="span-photo",
        name="SPAN · photo",
        architecture="SPAN",
        category="upscale",
        license="MIT",
        description="Photo-real content: web video, screen recordings, camera footage.",
        backends=("tensorrt", "tensorrt-rtx", "ncnn", "directml"),
        recommended_for=("photo", "general"),
    ),
    ModelInfo(
        id="figsr",
        name="FiGSR",
        architecture="Fourier Inception Gated",
        category="upscale",
        license="MIT",
        description="Frequency-domain SISR from the original enhancr author — 4.4M params, fast.",
        backends=("tensorrt", "ncnn"),
        recommended_for=("general",),
    ),
    ModelInfo(
        id="realesrgan-animevideo",
        name="RealESRGAN · anime video",
        architecture="SRVGGNet",
        category="upscale",
        license="BSD-3",
        description="The classic anime video model — small, proven, still solid.",
        backends=("tensorrt", "ncnn", "directml"),
        recommended_for=("anime", "general"),
    ),
    ModelInfo(
        id="realesrgan-photo",
        name="RealESRGAN · photo",
        architecture="RRDBNet",
        category="upscale",
        license="BSD-3",
        description="General purpose photo super-resolution.",
        backends=("tensorrt", "ncnn", "directml"),
        recommended_for=("photo",),
    ),
    ModelInfo(
        id="shufflecugan",
        name="ShuffleCUGAN",
        architecture="CUGAN + PixelShuffle",
        category="upscale",
        license="MIT",
        description="Lightweight CUGAN variant tuned for speed on anime.",
        backends=("tensorrt", "ncnn"),
        recommended_for=("anime",),
    ),
    ModelInfo(
        id="realcugan",
        name="RealCUGAN",
        architecture="CUGAN",
        category="upscale",
        license="MIT",
        description="Bilibili's anime upscaler with aggressive de-noise leaning.",
        backends=("tensorrt",),
        recommended_for=("anime",),
    ),
    ModelInfo(
        id="rife-4.26",
        name="RIFE 4.26",
        architecture="IFNet",
        category="interpolate",
        license="MIT",
        description="Latest Practical-RIFE release with improved anime handling.",
        backends=("tensorrt", "ncnn", "directml", "pytorch"),
        recommended_for=("general", "anime"),
    ),
    ModelInfo(
        id="rife-4.26-heavy",
        name="RIFE 4.26 · heavy",
        architecture="IFNet-L",
        category="interpolate",
        license="MIT",
        description="Heavy variant — fewer motion artifacts, slower.",
        backends=("tensorrt", "pytorch"),
        recommended_for=("general",),
    ),
    ModelInfo(
        id="gmfss-fortuna",
        name="GMFSS Fortuna",
        architecture="GMFlow + Fusion",
        category="interpolate",
        license="MIT",
        description="Dedicated anime interpolation — unmatched on 2D content.",
        backends=("tensorrt", "pytorch"),
        recommended_for=("anime",),
    ),
    ModelInfo(
        id="gmfss-union",
        name="GMFSS Union",
        architecture="GMFlow + Fusion",
        category="interpolate",
        license="MIT",
        description="Union variant of GMFSS — alternative anime trade-off curve.",
        backends=("tensorrt", "pytorch"),
        recommended_for=("anime",),
    ),
    ModelInfo(
        id="dpir",
        name="DPIR",
        architecture="DRUNet prior",
        category="restore",
        license="Apache-2.0",
        description="Plug-and-play denoising/deblurring with an unfolding prior.",
        backends=("tensorrt", "directml"),
        recommended_for=("general",),
    ),
    ModelInfo(
        id="scunet",
        name="SCUNet",
        architecture="Swin Conv UNet",
        category="restore",
        license="Apache-2.0",
        description="Practical blind denoising — stronger on real noise, slower.",
        backends=("tensorrt",),
        recommended_for=("general",),
    ),
)


def list_models() -> list[dict]:
    return [model.as_json() for model in CATALOG]
