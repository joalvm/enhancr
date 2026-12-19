"""The render plan: a job spec in, every requirement checked before a frame is requested.

Runs against a fake runtime — empty files where the real binaries would be —
so the rules are tested without VapourSynth, TensorRT or a GPU."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from pipeline.errors import BackendError
from pipeline.render.plan import OPTION_ORDER, build_plan
from support.cases import fixed_order

JOB = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"


def _varint(value: int) -> bytes:
    out = bytearray()
    while True:
        byte = value & 0x7F
        value >>= 7
        if value:
            out.append(byte | 0x80)
        else:
            out.append(byte)
            return bytes(out)


def _field(number: int, payload: bytes) -> bytes:
    return _varint(number << 3 | 2) + _varint(len(payload)) + payload


def onnx_model(dims: list[Any], elem_type: int = 1) -> bytes:
    """Smallest ModelProto whose single input declares `dims` (ints or dynamic axis names)."""
    shape = b"".join(
        _field(1, b"\x08" + _varint(dim))
        if isinstance(dim, int)
        else _field(1, _field(2, dim.encode()))
        for dim in dims
    )
    tensor = b"\x08" + _varint(elem_type) + _field(2, shape)  # elem_type + shape
    value_info = _field(1, b"input") + _field(2, _field(1, tensor))

    return _field(7, _field(11, value_info))


@pytest.fixture
def fake_runtime(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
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

    models = {
        "2x-LiveActionV1.onnx": onnx_model([1, 3, "h", "w"]),
        "rife_v4.26.onnx": onnx_model([1, 11, "h", "w"]),
        "drunet_color.onnx": onnx_model([1, 4, "h", "w"]),
        "fixed.onnx": onnx_model([1, 3, 512, 512]),
    }
    (home / "models").mkdir(parents=True)
    for name, content in models.items():
        (home / "models" / name).write_bytes(content)

    (tmp_path / "clip.mp4").write_bytes(b"")
    monkeypatch.setenv("ENHANCR_HOME", str(home))
    monkeypatch.setattr("pipeline.render.plan.gpu_memory_mb", lambda: None)  # no card to ask

    return home


def job(*steps: dict[str, Any], **overrides: Any) -> dict[str, Any]:
    return {
        "id": JOB,
        "inputPath": str(Path(overrides.pop("input", "C:/nowhere/clip.mp4"))),
        "output": {
            "directory": None,
            "container": "mkv",
            "videoCodec": "auto",
            "quality": 18,
            "hardwareEncoder": True,
        },
        "steps": list(steps),
        **overrides,
    }


UPSCALE = {"kind": "upscale", "model": "2x-LiveActionV1"}
DEBAND = {"kind": "deband", "range": 15, "y": 64, "cb": 64, "cr": 64}


def test_a_job_comes_back_as_a_plan_with_every_path_resolved(fake_runtime: Path) -> None:
    plan = build_plan(job(UPSCALE, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["jobId"] == JOB
    inference = plan["steps"][0]["inference"]
    assert (
        Path(inference["onnx"]).read_bytes()
        == (fake_runtime / "models" / "2x-LiveActionV1.onnx").read_bytes()
    )
    assert inference["scale"] == 2
    assert inference["engine"] is None
    assert Path(plan["plugins"]["lsmas"]).exists()


def test_the_option_order_is_the_one_the_contracts_fixed() -> None:
    assert list(OPTION_ORDER) == fixed_order()


def test_each_standalone_class_plans_as_a_step_of_its_own(fake_runtime: Path) -> None:
    denoise = {"kind": "denoise", "model": "drunet_color", "sigma": 20, "numStreams": 2}

    plan = build_plan(job(DEBAND, denoise, input=str(fake_runtime.parent / "clip.mp4")))

    assert [step["kind"] for step in plan["steps"]] == ["deband", "denoise"]
    assert plan["steps"][0]["range"] == 15
    assert plan["steps"][0]["cb"] == 64
    assert "f3kdb" in plan["steps"][0]["plugins"]
    assert plan["steps"][1]["model"] == "drunet_color"
    assert plan["steps"][1]["sigma"] == 20
    assert plan["steps"][1]["streams"] == 2


def test_the_plan_sorts_the_chain_by_the_option_order(fake_runtime: Path) -> None:
    sharpen = {"kind": "restore", "sharpen": {"enabled": True}}
    interpolate = {"kind": "interpolate", "model": "rife-4.26", "multiplier": 3}

    plan = build_plan(
        job(interpolate, UPSCALE, sharpen, DEBAND, input=str(fake_runtime.parent / "clip.mp4"))
    )

    # The chain order is the backend's: deband, upscale, sharpen, interpolate.
    assert [step["kind"] for step in plan["steps"]] == [
        "deband",
        "upscale",
        "sharpen",
        "interpolate",
    ]
    assert plan["steps"][3]["multiplier"] == 3


def test_a_missing_input_video_is_named(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(job(UPSCALE, input="C:/nowhere/clip.mp4"))

    assert failure.value.code == "not-found"
    assert "clip.mp4" in failure.value.message


def test_a_missing_model_is_named(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(
            job({"kind": "upscale", "model": "ghost"}, input=str(fake_runtime.parent / "clip.mp4"))
        )

    assert failure.value.code == "not-found"
    assert "ghost" in failure.value.message


def test_a_model_with_a_fixed_input_size_cannot_take_whole_frames(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(
            job({"kind": "upscale", "model": "fixed"}, input=str(fake_runtime.parent / "clip.mp4"))
        )

    assert failure.value.code == "bad-request"
    assert "512×512" in failure.value.message


def test_a_restore_step_with_no_mode_on_is_not_work(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(job({"kind": "restore"}, input=str(fake_runtime.parent / "clip.mp4")))

    assert failure.value.code == "bad-request"


def test_each_enabled_mode_requires_its_plugin(fake_runtime: Path) -> None:
    (fake_runtime / "plugins" / "neo-f3kdb.dll").unlink()

    with pytest.raises(BackendError) as failure:
        build_plan(
            job(
                {"kind": "restore", "deband": {"enabled": True}},
                input=str(fake_runtime.parent / "clip.mp4"),
            )
        )

    assert failure.value.code == "not-found"
    assert "neo-f3kdb.dll" in failure.value.message


def test_a_standalone_class_requires_its_plugin(fake_runtime: Path) -> None:
    (fake_runtime / "plugins" / "AddGrain.dll").unlink()

    with pytest.raises(BackendError) as failure:
        build_plan(
            job({"kind": "grain", "strength": 4}, input=str(fake_runtime.parent / "clip.mp4"))
        )

    assert failure.value.code == "not-found"
    assert "AddGrain.dll" in failure.value.message


def test_a_denoise_step_without_a_model_is_not_work(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(job({"kind": "denoise"}, input=str(fake_runtime.parent / "clip.mp4")))

    assert failure.value.code == "bad-request"
    assert "denoise" in failure.value.message


def test_a_restore_step_expands_into_the_standalone_steps_it_has_on(fake_runtime: Path) -> None:
    restore = {
        "kind": "restore",
        "model": "drunet_color",
        "numStreams": 3,
        "deband": {"enabled": True},
        "denoiseML": {"enabled": True, "sigma": 20},
        "sharpen": {"enabled": True, "strength": 0.5},
    }

    plan = build_plan(job(restore, input=str(fake_runtime.parent / "clip.mp4")))

    # The passes run in the fixed order, and each carries the numbers its mode had.
    assert [step["kind"] for step in plan["steps"]] == ["deband", "denoise", "sharpen"]
    assert plan["steps"][1]["model"] == "drunet_color"
    assert plan["steps"][1]["sigma"] == 20
    assert plan["steps"][1]["streams"] == 3
    assert plan["steps"][2]["strength"] == 0.5


def test_a_restore_step_saved_without_its_stream_count_gets_the_default(fake_runtime: Path) -> None:
    restore = {"kind": "restore", "model": "drunet_color", "denoiseML": {"enabled": True}}

    plan = build_plan(job(restore, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["steps"][0]["streams"] == 4


def test_an_incomplete_runtime_stops_the_job_before_it_starts(fake_runtime: Path) -> None:
    (fake_runtime / "vs-portable" / "VSPipe.exe").unlink()

    with pytest.raises(BackendError) as failure:
        build_plan(job(UPSCALE, input=str(fake_runtime.parent / "clip.mp4")))

    assert failure.value.code == "unavailable"
    assert "VSPipe.exe" in failure.value.message


def test_scene_detection_turns_off_without_its_plugin(fake_runtime: Path) -> None:
    (fake_runtime / "plugins" / "misc.dll").unlink()
    interpolate = {
        "kind": "interpolate",
        "model": "rife-4.26",
        "multiplier": 2,
        "sceneDetection": True,
    }

    plan = build_plan(job(interpolate, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["steps"][0]["sceneDetection"] is False


def test_defaults_fill_in_for_a_spec_an_older_version_wrote(fake_runtime: Path) -> None:
    plan = build_plan(job(UPSCALE, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["steps"][0]["streams"] == 4
    assert plan["steps"][0]["tile"] is None
    assert plan["steps"][0]["target"] is None


def test_an_upscale_carries_the_size_asked_as_its_target(fake_runtime: Path) -> None:
    plan = build_plan(job({**UPSCALE, "size": 2160}, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["steps"][0]["target"] == 2160


@pytest.mark.parametrize("size", [2000, 0, -2160, "2160", 2160.0, True])
def test_a_size_outside_the_standard_list_is_a_malformed_job(fake_runtime: Path, size: Any) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(job({**UPSCALE, "size": size}, input=str(fake_runtime.parent / "clip.mp4")))

    assert failure.value.code == "bad-request"
    assert repr(size) in failure.value.message


def test_a_number_out_of_range_is_a_malformed_job(fake_runtime: Path) -> None:
    with pytest.raises(BackendError) as failure:
        build_plan(job({**UPSCALE, "numStreams": 0}, input=str(fake_runtime.parent / "clip.mp4")))

    assert failure.value.code == "bad-request"
    assert "numStreams" in failure.value.message


def test_a_half_precision_model_is_marked_in_the_plan(fake_runtime: Path) -> None:
    (fake_runtime / "models" / "half.onnx").write_bytes(onnx_model([1, 3, "h", "w"], elem_type=10))

    full = build_plan(job(UPSCALE, input=str(fake_runtime.parent / "clip.mp4")))
    half = build_plan(
        job({"kind": "upscale", "model": "half"}, input=str(fake_runtime.parent / "clip.mp4"))
    )

    assert full["steps"][0]["inference"]["half"] is False
    assert half["steps"][0]["inference"]["half"] is True


def test_the_plan_tells_the_card_it_runs_on(
    fake_runtime: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("pipeline.render.plan.gpu_memory_mb", lambda: 8192)
    denoise = {"kind": "denoise", "model": "drunet_color"}

    plan = build_plan(job(UPSCALE, denoise, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["gpu"] == {"memoryMb": 8192}
    # Every model is told too: each takes the streams that fit on that card.
    assert plan["steps"][0]["inference"]["memoryMb"] == 8192
    assert plan["steps"][1]["inference"]["memoryMb"] == 8192


def test_a_card_that_does_not_say_its_memory_is_not_made_up(fake_runtime: Path) -> None:
    plan = build_plan(job(UPSCALE, input=str(fake_runtime.parent / "clip.mp4")))

    assert plan["gpu"] == {"memoryMb": None}
    assert plan["steps"][0]["inference"]["memoryMb"] is None
