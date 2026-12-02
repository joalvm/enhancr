"""What a failed engine build leaves behind, and which ceiling a card can hold."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from pipeline.engines import builder, fit
from pipeline.errors import BackendError, ENGINE_FAILED


class _BuilderThatFails:
    """A builder that saved its engine and then died — out of memory while trying it."""

    def __init__(self, cmd: list[str], **_options: Any) -> None:
        self.stdout = iter(["[E] Error[10]: [optimizer.cpp::computeCosts::", "could not infer"])

        saved = next(argument for argument in cmd if argument.startswith("--saveEngine="))
        Path(saved.split("=", 1)[1]).write_bytes(b"half an engine")

    def wait(self) -> int:
        return 1

    def kill(self) -> None:
        return None


def _compile_that_needs(mb_per_megapixel: float) -> Any:
    """A stand-in for the builder: every ceiling takes its pixels times the appetite, and says so."""
    built: list[str] = []

    def compile(onnx_path: Path, model_id: str, fp16: bool, shape: str, *_args: Any, **_options: Any) -> builder.Compiled:
        built.append(shape)
        path = builder.engine_path(model_id, fp16, shape)
        path.write_bytes(b"engine")

        return builder.Compiled(path, activation_mb=mb_per_megapixel * fit._megapixels(shape), weights_mb=10)

    compile.built = built

    return compile


def _build(streams: int = fit.DEFAULT_STREAMS) -> fit.Build:
    return fit.Build(Path("model.onnx"), "model", streams=streams)


@pytest.fixture
def cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("ENHANCR_ENGINE_CACHE", str(tmp_path))

    return tmp_path


def test_a_build_that_fails_after_saving_leaves_no_engine_behind(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(builder.runtime, "trtexec_path", lambda: Path("trtexec"))
    monkeypatch.setattr(builder, "onnx_inputs", lambda path: [])
    monkeypatch.setattr(builder.subprocess, "Popen", _BuilderThatFails)

    with pytest.raises(BackendError) as failed:
        builder.build_engine(Path("model.onnx"), "model", True, "4096x4096")  # type: ignore[arg-type]

    assert failed.value.code == ENGINE_FAILED
    assert not builder.engine_path("model", True, "4096x4096").exists()
    assert builder.resolve_engine("model") is None


def test_a_build_ends_once_the_engine_is_saved(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """The builder's own speed trial asks for the memory of a huge frame; the job measures speed itself."""
    commands: list[list[str]] = []

    class _Done:
        def __init__(self, cmd: list[str], **_options: Any) -> None:
            commands.append(cmd)
            self.stdout = iter(["[TRT] Total Activation Memory: 4000000000 bytes"])

            saved = next(argument for argument in cmd if argument.startswith("--saveEngine="))
            Path(saved.split("=", 1)[1]).write_bytes(b"engine")

        def wait(self) -> int:
            return 0

        def kill(self) -> None:
            return None

    monkeypatch.setattr(builder.runtime, "trtexec_path", lambda: Path("trtexec"))
    monkeypatch.setattr(builder, "onnx_inputs", lambda path: [])
    monkeypatch.setattr(builder.subprocess, "Popen", _Done)

    engine = builder.build_engine(Path("model.onnx"), "model", True, "1088x1920")  # type: ignore[arg-type]

    assert engine.exists()
    assert "--skipInference" in commands[0]
    assert fit._megapixels("1088x1920") == pytest.approx(2.089, abs=1e-3)


def test_the_budget_leaves_room_for_everything_else_on_the_card(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)

    alone = fit.frame_budget_mb(1)

    assert alone == 8191 - fit.HEADROOM_MB
    assert fit.frame_budget_mb(4) < alone  # every extra stream runs its own copy of a frame's working memory

    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: None)

    assert fit.frame_budget_mb(4) is None


def test_a_card_that_tells_its_memory_gets_the_largest_ceiling_it_holds(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    compile = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)
    monkeypatch.setattr(fit, "_compile", compile)

    engine = fit.build_engine_resilient(_build(streams=1))

    # 2 GB per megapixel inside a 6 GB budget: 1920x1920 overruns, 1080p does not.
    assert engine == builder.engine_path("model", True, "1088x1920")
    assert compile.built == ["576x1024", "1088x1920"]  # measured at the smallest ceiling, then built once
    assert not builder.engine_path("model", True, "576x1024").exists()


def test_more_streams_mean_a_lower_ceiling(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    compile = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)
    monkeypatch.setattr(fit, "_compile", compile)

    engine = fit.build_engine_resilient(_build(streams=4))

    assert engine == builder.engine_path("model", True, "720x1280")


def test_a_small_card_stops_lower_still(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    compile = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 6144)
    monkeypatch.setattr(fit, "_compile", compile)

    engine = fit.build_engine_resilient(_build(streams=1))

    assert engine == builder.engine_path("model", True, "720x1280")


def test_a_ceiling_that_overruns_once_measured_is_left_for_the_next_one_down(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    built: list[str] = []

    def compile(onnx_path: Path, model_id: str, fp16: bool, shape: str, *_args: Any, **_options: Any) -> builder.Compiled:
        built.append(shape)
        path = builder.engine_path(model_id, fp16, shape)
        path.write_bytes(b"engine")
        # The small measurement undercounts what big frames take.
        appetite = 2000 if shape == "576x1024" else 3000

        return builder.Compiled(path, activation_mb=appetite * fit._megapixels(shape), weights_mb=10)

    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: 8191)
    monkeypatch.setattr(fit, "_compile", compile)

    engine = fit.build_engine_resilient(_build(streams=1))

    assert built == ["576x1024", "1088x1920", "720x1280"]
    assert engine == builder.engine_path("model", True, "720x1280")
    assert not builder.engine_path("model", True, "1088x1920").exists()


def test_without_a_card_that_tells_its_memory_the_ladder_is_tried_from_the_top(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    compile = _compile_that_needs(2000)
    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: None)
    monkeypatch.setattr(fit, "_compile", compile)

    engine = fit.build_engine_resilient(_build())

    assert engine == builder.engine_path("model", True, "4096x4096")
    assert compile.built == ["4096x4096"]


def test_a_ceiling_that_fails_to_build_is_left_for_the_next_one_down(cache: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    compile = _compile_that_needs(2000)
    real = compile
    attempts: list[str] = []

    def failing(onnx_path: Path, model_id: str, fp16: bool, shape: str, *args: Any, **options: Any) -> builder.Compiled:
        attempts.append(shape)
        error = BackendError(ENGINE_FAILED, "out of memory")

        if shape == "4096x4096":
            raise error

        return real(onnx_path, model_id, fp16, shape, *args, **options)

    monkeypatch.setattr(fit, "gpu_memory_mb", lambda: None)
    monkeypatch.setattr(fit, "_compile", failing)

    engine = fit.build_engine_resilient(_build())

    assert attempts == ["4096x4096", "3840x3840"]
    assert engine == builder.engine_path("model", True, "3840x3840")
