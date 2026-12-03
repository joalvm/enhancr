"""Catalog recommendations, display names and user-added models parsed from filename."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from pipeline.models import catalog

if TYPE_CHECKING:
    from pathlib import Path


@pytest.fixture
def models_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A models folder holding every curated file, with no engine compiled for any of them."""
    for model in catalog.CATALOG:
        (tmp_path / model.file).write_bytes(b"")

    monkeypatch.setattr(catalog.runtime, "models_dir", lambda: tmp_path)
    monkeypatch.setattr(catalog, "resolve_engine", lambda model_id: None)

    return tmp_path


@pytest.mark.parametrize(
    ("stem", "category"),
    [
        ("rife_v4.6", "interpolate"),
        ("drunet_deblocking_color", "restore"),
        ("scunet", "restore"),
        ("noise0_model", "restore"),
        ("noise0_scale2.0x_model", "upscale"),
        ("up2x-latest-denoise1x", "upscale"),
        ("pro-conservative-up3x", "upscale"),
        ("4x-AnimeSharp", "upscale"),
        ("some-random-model", "upscale"),
    ],
)
def test_category_read_from_the_filename(stem: str, category: str) -> None:
    assert catalog.model_category(stem) == category


@pytest.mark.parametrize(
    ("stem", "scale"),
    [
        ("4x-AnimeSharp", 4),
        ("RealESRGAN_x4", 4),
        ("2x_Nome", 2),
        ("RealESRGANv2-animevideo-xsx4", 4),
        ("scale2.0x_model", 2),
        ("up2x-latest-no-denoise", 2),
        ("up2x-latest-denoise1x", 2),
        ("pro-denoise3x-up3x", 3),
        ("noise0_model", None),
        ("rife_v4.6", None),
    ],
)
def test_scale_read_from_the_filename(stem: str, scale: int | None) -> None:
    assert catalog.model_scale(stem) == scale


def test_the_recommended_models_come_first_and_say_what_they_are_for(models_dir: Path) -> None:
    (models_dir / "my-model.onnx").write_bytes(b"")

    listed = catalog.list_models()
    picks = [model for model in listed if model["recommended"]]

    assert len(picks) > 0
    assert listed[: len(picks)] == picks
    assert len(listed) == len(catalog.CATALOG) + 1

    for pick in picks:
        assert pick["use"] is not None
        assert pick["name"] != ""
        assert pick["installed"] is True

    for other in listed[len(picks) :]:
        assert other["use"] is None
        assert other["recommended"] is False


def test_every_kind_has_a_recommended_model() -> None:
    picks = {model.category for model in catalog.CATALOG if model.recommended}

    assert picks == {"upscale", "interpolate", "restore"}


def test_the_first_recommended_upscaler_is_for_live_action() -> None:
    upscales = [
        model for model in catalog.CATALOG if model.category == "upscale" and model.recommended
    ]

    assert upscales[0].use == "liveAction"


def test_a_recommended_model_that_is_not_on_disk_is_said_so(models_dir: Path) -> None:
    first = catalog.CATALOG[0]
    (models_dir / first.file).unlink()

    listed = next(model for model in catalog.list_models() if model["id"] == first.id)

    assert listed["installed"] is False
    assert listed["sizeMb"] is None


def test_an_added_model_is_listed_by_its_file_name_without_a_recommendation(
    models_dir: Path,
) -> None:
    (models_dir / "drunet_deblocking_gray.onnx").write_bytes(b"x" * 1000)

    listed = {model["id"]: model for model in catalog.list_models()}

    assert listed["drunet_deblocking_gray"] == {
        "id": "drunet_deblocking_gray",
        "name": "drunet_deblocking_gray",
        "category": "restore",
        "use": None,
        "recommended": False,
        "license": "Custom",
        "description": "Added by the user (ONNX in the models folder).",
        "scale": None,
        "engineReady": False,
        "installed": True,
        "sizeMb": pytest.approx(0.001),
    }
