"""The enhancement classes at the plan level: their default numbers, their bounds.

Beside test_plan.py, whose job and ONNX helpers these tests import; the runtime they
fake is the subset those helpers touch."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

from pipeline.errors import BackendError
from pipeline.render.plan import build_plan

RENDER_TESTS = Path(__file__).resolve().parent
if str(RENDER_TESTS) not in sys.path:
    sys.path.insert(0, str(RENDER_TESTS))

from test_plan import job, onnx_model  # noqa: E402

# Each filter class's numbers written out — the defaults its mode carried — and the
# plugin key its VSPipe module loads.
FILTER_DEFAULTS = {
    "deband": ({"range": 15, "y": 64, "cb": 64, "cr": 64}, "f3kdb"),
    "temporal": ({"thsad": 400, "blockSize": 16}, "mv"),
    "spatial": ({"sigma": 2, "blockSize": 16}, "fft3d"),
    "sharpen": ({"strength": 0.4}, "akarin"),
    "grain": ({"strength": 4, "seed": 1}, "grain"),
}


@pytest.fixture
def fake_runtime(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """The runtime pieces a class plan needs: binaries, every filter plugin, two models."""
    home = tmp_path / "runtime"
    for relative in (
        "vs-portable/VSPipe.exe",
        "bin/ffmpeg.exe",
        "bin/ffprobe.exe",
        "plugins/LSMASHSource.dll",
        "plugins/vsov.dll",
        "plugins/vstrt_rtx.dll",
        "plugins/misc.dll",
        "plugins/neo-f3kdb.dll",
        "plugins/neo-mv.dll",
        "plugins/neo-fft3d.dll",
        "plugins/akarin.dll",
        "plugins/AddGrain.dll",
    ):
        target = home / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"")

    (home / "models").mkdir(parents=True)
    for name, content in (
        ("2x-LiveActionV1.onnx", onnx_model([1, 3, "h", "w"])),
        ("drunet_color.onnx", onnx_model([1, 4, "h", "w"])),
    ):
        (home / "models" / name).write_bytes(content)

    (tmp_path / "clip.mp4").write_bytes(b"")
    monkeypatch.setenv("ENHANCR_HOME", str(home))
    monkeypatch.setattr("pipeline.render.plan.gpu_memory_mb", lambda: None)

    return home


@pytest.mark.parametrize("kind", list(FILTER_DEFAULTS))
def test_a_filter_class_without_numbers_plans_with_its_mode_defaults(
    fake_runtime: Path, kind: str
) -> None:
    numbers, plugin = FILTER_DEFAULTS[kind]

    plan = build_plan(job({"kind": kind}, input=str(fake_runtime.parent / "clip.mp4")))
    step = plan["steps"][0]

    assert step["kind"] == kind
    assert {key: step[key] for key in numbers} == numbers
    assert plugin in step["plugins"]


def test_a_denoise_step_defaults_its_sigma_and_rejects_one_out_of_bounds(
    fake_runtime: Path,
) -> None:
    base = {"kind": "denoise", "model": "drunet_color"}

    plan = build_plan(job(dict(base), input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["steps"][0]["sigma"] == 15

    for sigma in (0, 101):
        with pytest.raises(BackendError) as failure:
            build_plan(job({**base, "sigma": sigma}, input=str(fake_runtime.parent / "clip.mp4")))

        assert failure.value.code == "bad-request"


def test_an_unknown_class_is_a_malformed_job_that_names_it(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(job({"kind": "invent"}, input=str(fake_runtime.parent / "clip.mp4")))

    assert failure.value.code == "bad-request"
    assert "invent" in failure.value.message
