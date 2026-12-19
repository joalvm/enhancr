"""The VSPipe filter modules through steps.apply, with a recorder standing in for vapoursynth.

The real plugins and the real card run inside VSPipe; what each pass asks of them is what a
unit test can hold to account. Everything the fake import adds to sys.modules leaves with it."""

from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path
from typing import TYPE_CHECKING, Any

import pytest

if TYPE_CHECKING:
    from collections.abc import Iterator

RENDER = Path(__file__).resolve().parents[2] / "src" / "pipeline" / "render"

RGBS, RGB, YUV, GRAY = 1, 2, 3, 4
YUV444P16, YUV420P8, GRAYS = 5, 6, 7

# The top-level render modules the import pulls in, popped by exact name: the dotted
# `pipeline.render.*` modules other tests hold must stay where they are.
RENDER_MODULES = (
    "steps",
    "deband",
    "temporal",
    "denoise",
    "spatial",
    "sharpen",
    "grain",
    "upscale",
    "color",
    "inference",
    "stream_fit",
    "tiling",
    "sizing",
)

Call = tuple[str, str, tuple[Any, ...], dict[str, Any]]

CLIP_OPS = ("BlankClip", "AddBorders", "Crop", "Bicubic")


class _Format:
    """Enough of a format for the conversions to route through the fake resize."""

    def __init__(self, format_id: int, family: int) -> None:
        self.id = format_id
        self.color_family = family


class _Clip:
    """A clip that answers the few calls a pass makes on what it is handed."""

    def __init__(self, calls: list[Call]) -> None:
        self.calls = calls
        self.width = 64
        self.height = 48
        self.format = _Format(RGBS, RGB)
        self.std = _ClipOps(calls, "clip.std")
        self.resize = _ClipOps(calls, "clip.resize")


class _ClipOps:
    def __init__(self, calls: list[Call], label: str) -> None:
        self._calls = calls
        self._label = label

    def __getattr__(self, function: str) -> Any:
        if function not in CLIP_OPS:
            raise AttributeError(function)

        def record(**kwargs: Any) -> _Clip:
            self._calls.append((self._label, function, (), kwargs))

            return _Clip(self._calls)

        return record


class _Recorder:
    """One plugin function: it writes the call down and hands back a fresh clip."""

    def __init__(self, calls: list[Call], plugin: str, function: str) -> None:
        self._calls = calls
        self._plugin = plugin
        self._function = function

    def __call__(self, *args: Any, **kwargs: Any) -> _Clip:
        self._calls.append((self._plugin, self._function, args, kwargs))

        return _Clip(self._calls)


class _Namespace:
    """`core.<plugin>`: every attribute is a recorder for that plugin's functions."""

    def __init__(self, calls: list[Call], plugin: str) -> None:
        self._calls = calls
        self._plugin = plugin

    def __getattr__(self, function: str) -> _Recorder:
        return _Recorder(self._calls, self._plugin, function)


class _Core:
    """`core`, with `std` spelled out because LoadPlugin is asserted by name."""

    def __init__(self, calls: list[Call]) -> None:
        self.calls = calls
        self.std = _Namespace(calls, "std")

    def __getattr__(self, plugin: str) -> _Namespace:
        return _Namespace(self.calls, plugin)


class _FakeVapourSynth:
    """The vapoursynth module shape the filter modules touch, around a recording core."""

    RGBS = RGBS
    RGB = RGB
    YUV = YUV
    GRAY = GRAY
    YUV444P16 = YUV444P16
    YUV420P8 = YUV420P8
    GRAYS = GRAYS
    VideoNode = type("VideoNode", (), {})
    VideoFrame = type("VideoFrame", (), {})

    def __init__(self, calls: list[Call]) -> None:
        self.core = _Core(calls)


StepsBundle = tuple[types.ModuleType, list[Call]]


@pytest.fixture
def vs_steps(monkeypatch: pytest.MonkeyPatch) -> Iterator[StepsBundle]:
    """`steps` and its filter modules against the recorder, fresh for every test."""
    calls: list[Call] = []

    for name in RENDER_MODULES:
        sys.modules.pop(name, None)

    monkeypatch.setitem(sys.modules, "vapoursynth", _FakeVapourSynth(calls))
    monkeypatch.syspath_prepend(str(RENDER))

    try:
        yield importlib.import_module("steps"), calls
    finally:
        for name in RENDER_MODULES:
            sys.modules.pop(name, None)


def _color() -> Any:
    """A real `Color` from the module the fake import loaded."""
    return importlib.import_module("color").Color(None, 1080)


def _clip(calls: list[Call]) -> _Clip:
    return _Clip(calls)


def _calls_of(calls: list[Call], namespace: str, function: str) -> list[Call]:
    return [call for call in calls if call[0] == namespace and call[1] == function]


def _record_infer(calls: list[Call]) -> Any:
    """The `infer` double: a model pass that only writes down what it was handed."""

    def infer(inputs: Any, inference: Any, streams: Any, *, cost: Any = None) -> _Clip:
        calls.append(("infer", "infer", (tuple(inputs), inference, streams), {"cost": cost}))

        return _Clip(calls)

    return infer


def test_a_filter_loads_its_plugin_before_running_it(vs_steps: StepsBundle) -> None:
    module, calls = vs_steps
    step = {
        "kind": "deband",
        "range": 20,
        "y": 70,
        "cb": 65,
        "cr": 60,
        "plugins": {"f3kdb": "deband-plugin.dll"},
    }

    module.apply(step, _clip(calls), _color(), _clip(calls))

    loaded = _calls_of(calls, "std", "LoadPlugin")
    deband = _calls_of(calls, "neo_f3kdb", "Deband")

    assert loaded == [("std", "LoadPlugin", (), {"path": "deband-plugin.dll"})]
    assert calls.index(loaded[0]) < calls.index(deband[0])
    # The filter works on 16-bit 4:4:4: debanding a chroma-subsampled picture would smear it.
    assert _calls_of(calls, "clip.resize", "Bicubic") == [
        ("clip.resize", "Bicubic", (), {"format": YUV444P16, "matrix_s": "709"})
    ]
    assert deband[0][3] == {
        "range": 20,
        "y": 70,
        "cb": 65,
        "cr": 60,
        "grainy": 0,
        "grainc": 0,
        "scale": True,
    }


def test_temporal_analyses_motion_and_degrains_with_its_block_and_threshold(
    vs_steps: StepsBundle,
) -> None:
    module, calls = vs_steps
    step = {"kind": "temporal", "thsad": 250, "blockSize": 32, "plugins": {"mv": "mv-plugin.dll"}}

    module.apply(step, _clip(calls), _color(), _clip(calls))

    mv = [call[1] for call in calls if call[0] == "neo_mv"]
    assert mv == ["Super", "AnalyseMany", "Degrain1"]
    # The motion search works on 4:2:0 8-bit, whatever came in.
    assert _calls_of(calls, "clip.resize", "Bicubic") == [
        ("clip.resize", "Bicubic", (), {"format": YUV420P8, "matrix_s": "709"})
    ]
    assert _calls_of(calls, "neo_mv", "Super")[0][3] == {
        "blksize": 32,
        "overlap": 8,
        "pad": 32,
        "pel": 1,
    }
    assert _calls_of(calls, "neo_mv", "AnalyseMany")[0][3] == {"radius": 1}
    assert _calls_of(calls, "neo_mv", "Degrain1")[0][3] == {"thsad": 250}


def test_spatial_runs_the_fft_domain_denoise_at_its_block_size(vs_steps: StepsBundle) -> None:
    module, calls = vs_steps
    step = {"kind": "spatial", "sigma": 4.5, "blockSize": 8, "plugins": {"fft3d": "fft-plugin.dll"}}

    module.apply(step, _clip(calls), _color(), _clip(calls))

    assert _calls_of(calls, "neo_fft3d", "FFT3D")[0][3] == {"sigma": 4.5, "bw": 8, "bh": 8, "bt": 3}


def test_sharpen_hands_cas_the_peak_of_its_strength(vs_steps: StepsBundle) -> None:
    module, calls = vs_steps
    step = {"kind": "sharpen", "strength": 0.5, "plugins": {"akarin": "akarin-plugin.dll"}}
    peak = f"{-1.0 / (8.0 - 3.0 * 0.5):.6f}"

    module.apply(step, _clip(calls), _color(), _clip(calls))

    expression = _calls_of(calls, "akarin", "Expr")[0][2][1]

    assert isinstance(expression, str)
    assert peak in expression


def test_grain_adds_the_variance_of_its_strength_with_its_seed(vs_steps: StepsBundle) -> None:
    module, calls = vs_steps
    step = {"kind": "grain", "strength": 6, "seed": 9, "plugins": {"grain": "grain-plugin.dll"}}

    module.apply(step, _clip(calls), _color(), _clip(calls))

    assert _calls_of(calls, "grain", "Add")[0][3] == {"var": 36.0, "seed": 9}


def test_denoise_feeds_the_model_a_sigma_plane_at_its_stream_count(
    vs_steps: StepsBundle,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    module, calls = vs_steps
    monkeypatch.setattr(module.denoise, "infer", _record_infer(calls))
    step = {"kind": "denoise", "sigma": 30, "inference": {"modelId": "drunet"}, "streams": 2}

    module.apply(step, _clip(calls), _color(), _clip(calls))

    blanks = _calls_of(calls, "clip.std", "BlankClip")
    infer = _calls_of(calls, "infer", "infer")

    assert blanks[0][3] == {"format": GRAYS, "color": 30 / 255}
    inputs = infer[0][2][0]
    assert len(inputs) == 2
    assert infer[0][2][2] == 2
    assert infer[0][3] == {"cost": module.MB_PER_MEGAPIXEL["denoise"]}


def test_a_kind_no_module_takes_is_a_value_error(vs_steps: StepsBundle) -> None:
    module, calls = vs_steps

    with pytest.raises(ValueError, match="invent"):
        module.apply({"kind": "invent"}, _clip(calls), _color(), _clip(calls))


def test_the_step_table_registers_the_eight_classes(vs_steps: StepsBundle) -> None:
    module, _ = vs_steps

    assert sorted(module._STEPS) == sorted(
        ("upscale", "interpolate", "deband", "temporal", "denoise", "spatial", "sharpen", "grain")
    )

    for kind in ("deband", "temporal", "denoise", "spatial", "sharpen", "grain", "upscale"):
        assert module._STEPS[kind].__module__ == kind

    assert module._STEPS["interpolate"].__module__ == "steps"
