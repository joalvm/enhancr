"""What a failed engine build leaves behind, and which ceiling a card can hold."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from pipeline.engines import builder, fit
from pipeline.engines.onnx_inputs import InputInfo
from pipeline.errors import ENGINE_FAILED, BackendError


class _FakeProc:
    def __init__(self, stdout: list[str], code: int) -> None:
        self.stdout = iter(stdout)
        self._code = code

    def __enter__(self) -> _FakeProc:
        return self

    def __exit__(self, *_exc: object) -> None:
        return None

    def wait(self) -> int:
        return self._code

    def kill(self) -> None:
        return None


class _BuilderThatFails(_FakeProc):
    """A builder that saved its engine and then died — out of memory while trying it."""

    def __init__(self, cmd: list[str], **_options: Any) -> None:
        super().__init__(["[E] Error[10]: [optimizer.cpp::computeCosts::", "could not infer"], 1)
        saved = next(argument for argument in cmd if argument.startswith("--saveEngine="))
        Path(saved.split("=", 1)[1]).write_bytes(b"half an engine")


def _compile_that_needs(mb_per_megapixel: float) -> tuple[Any, list[str]]:
    """Stand-in builder: every ceiling takes its megapixels times appetite."""
    built: list[str] = []

    def fake_compile(request: builder.CompileRequest) -> builder.Compiled:
        built.append(request.max_shape)
        path = builder.engine_path(request.model_id, request.fp16, request.max_shape)
        path.write_bytes(b"engine")
        return builder.Compiled(
            path,
            activation_mb=mb_per_megapixel * fit.megapixels(request.max_shape),
            weights_mb=10,
        )

    return fake_compile, built


def _build(streams: int = fit.DEFAULT_STREAMS) -> fit.Build:
    return fit.Build(Path("model.onnx"), "model", streams=streams)


@pytest.fixture
def cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("ENHANCR_ENGINE_CACHE", str(tmp_path))
    return tmp_path


def test_a_build_that_fails_after_saving_leaves_no_engine_behind(
    cache: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    del cache
    monkeypatch.setattr(builder.runtime, "trtexec_path", lambda: Path("trtexec"))
    monkeypatch.setattr(builder, "onnx_inputs", lambda _path: [])
    monkeypatch.setattr(builder.subprocess, "Popen", _BuilderThatFails)

    with pytest.raises(BackendError) as failed:
        builder.build_engine(Path("model.onnx"), "model", True, "4096x4096")

    assert failed.value.code == ENGINE_FAILED
    assert not builder.engine_path("model", True, "4096x4096").exists()
    assert builder.resolve_engine("model") is None


def test_a_build_ends_once_the_engine_is_saved(
    cache: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Builder skips its own speed trial; the job measures speed on real frames."""
    del cache
    commands: list[list[str]] = []

    class _Done(_FakeProc):
        def __init__(self, cmd: list[str], **_options: Any) -> None:
            commands.append(cmd)
            super().__init__(["[TRT] Total Activation Memory: 4000000000 bytes"], 0)
            saved = next(argument for argument in cmd if argument.startswith("--saveEngine="))
            Path(saved.split("=", 1)[1]).write_bytes(b"engine")

    monkeypatch.setattr(builder.runtime, "trtexec_path", lambda: Path("trtexec"))
    monkeypatch.setattr(builder, "onnx_inputs", lambda _path: [])
    monkeypatch.setattr(builder.subprocess, "Popen", _Done)

    engine = builder.build_engine(Path("model.onnx"), "model", True, "1088x1920")

    assert engine.exists()
    assert "--skipInference" in commands[0]
    assert fit.megapixels("1088x1920") == pytest.approx(2.089, abs=1e-3)


def test_the_budget_leaves_room_for_everything_else_on_the_card(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)

    alone = fit.frame_budget_mb(1)
    four = fit.frame_budget_mb(4)

    assert alone == 8191 - fit.HEADROOM_MB
    assert alone is not None and four is not None
    assert four < alone

    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: None)
    assert fit.frame_budget_mb(4) is None


def test_a_card_that_tells_its_memory_gets_the_largest_ceiling_it_holds(
    cache: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    del cache
    fake_compile, built = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)
    monkeypatch.setattr(fit, "compile_engine", fake_compile)

    engine = fit.build_engine_resilient(_build(streams=1))

    assert engine == builder.engine_path("model", True, "1088x1920")
    assert built == ["576x1024", "1088x1920"]
    assert not builder.engine_path("model", True, "576x1024").exists()


def test_more_streams_mean_a_lower_ceiling(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    del cache
    fake_compile, _ = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)
    monkeypatch.setattr(fit, "compile_engine", fake_compile)

    engine = fit.build_engine_resilient(_build(streams=4))

    assert engine == builder.engine_path("model", True, "720x1280")


def test_a_small_card_stops_lower_still(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    del cache
    fake_compile, _ = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 6144)
    monkeypatch.setattr(fit, "compile_engine", fake_compile)

    engine = fit.build_engine_resilient(_build(streams=1))

    assert engine == builder.engine_path("model", True, "720x1280")


def test_a_ceiling_that_overruns_once_measured_is_left_for_the_next_one_down(
    cache: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    del cache
    built: list[str] = []

    def fake_compile(request: builder.CompileRequest) -> builder.Compiled:
        shape = request.max_shape
        built.append(shape)
        path = builder.engine_path(request.model_id, request.fp16, shape)
        path.write_bytes(b"engine")
        appetite = 2000 if shape == "576x1024" else 3000
        return builder.Compiled(path, activation_mb=appetite * fit.megapixels(shape), weights_mb=10)

    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)
    monkeypatch.setattr(fit, "compile_engine", fake_compile)

    engine = fit.build_engine_resilient(_build(streams=1))

    assert built == ["576x1024", "1088x1920", "720x1280"]
    assert engine == builder.engine_path("model", True, "720x1280")
    assert not builder.engine_path("model", True, "1088x1920").exists()


def test_without_a_card_that_tells_its_memory_the_ladder_is_tried_from_the_top(
    cache: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    del cache
    fake_compile, built = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: None)
    monkeypatch.setattr(fit, "compile_engine", fake_compile)

    engine = fit.build_engine_resilient(_build())

    assert engine == builder.engine_path("model", True, "4096x4096")
    assert built == ["4096x4096"]


def test_a_ceiling_that_fails_to_build_is_left_for_the_next_one_down(
    cache: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    del cache
    real, _ = _compile_that_needs(2000)
    attempts: list[str] = []

    def failing(request: builder.CompileRequest) -> builder.Compiled:
        attempts.append(request.max_shape)
        if request.max_shape == "4096x4096":
            raise BackendError(ENGINE_FAILED, "out of memory")
        return real(request)

    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: None)
    monkeypatch.setattr(fit, "compile_engine", failing)

    engine = fit.build_engine_resilient(_build())

    assert attempts == ["4096x4096", "3840x3840"]
    assert engine == builder.engine_path("model", True, "3840x3840")


def test_engine_shape_profiles_align_spatial_axes_to_64() -> None:
    flags = builder.shape_flags([InputInfo("input", (1, 3, "H", "W"), 1)], "720x1280", "1088x1920")

    assert flags == [
        "--minShapes=input:1x3x64x64",
        "--optShapes=input:1x3x768x1280",
        "--maxShapes=input:1x3x768x1280",
    ]
