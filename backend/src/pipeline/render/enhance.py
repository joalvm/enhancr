"""The six enhancement passes as standalone plan steps — one job step, one plan step.

Stdlib only: it validates the numbers and resolves the plugin or model each pass
needs. It never reads a frame."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from ..errors import BAD_REQUEST, BackendError
from .plan_inputs import parse_number, parse_streams, require_plugin, resolved_inference

# What one pass builds: the job step as it arrived, the step's label, the card's memory.
Builder = Callable[[dict[str, Any], str, int | None], dict[str, Any]]

# The plugin each filter pass loads inside VSPipe, under the key its module reads.
PLUGINS = {
    "deband": ("f3kdb", "neo-f3kdb.dll"),
    "temporal": ("mv", "neo-mv.dll"),
    "spatial": ("fft3d", "neo-fft3d.dll"),
    "sharpen": ("akarin", "akarin.dll"),
    "grain": ("grain", "AddGrain.dll"),
}

# Each pass's numbers with their defaults — the same ones their restore mode carried.
DEFAULTS = {
    "deband": {"range": 15, "y": 64, "cb": 64, "cr": 64},
    "temporal": {"thsad": 400, "blockSize": 16},
    "spatial": {"sigma": 2, "blockSize": 16},
    "sharpen": {"strength": 0.4},
    "grain": {"strength": 4, "seed": 1},
}


def denoise(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
    """The ML denoise pass — the only one that puts a model on the card."""
    model = step.get("model")

    if not model:
        raise BackendError(BAD_REQUEST, f"{label}: denoise names no model")

    return {
        "kind": "denoise",
        "model": model,
        "sigma": parse_number(step.get("sigma", 15), "sigma", label, (1, 100)),
        "inference": resolved_inference(model, label, memory),
        "streams": parse_streams(step, label),
    }


def _filter_pass(kind: str) -> Builder:
    """A pass that only loads its plugin and runs its filter over the picture."""

    def build(step: dict[str, Any], label: str, memory: int | None) -> dict[str, Any]:
        del memory
        return _pass(kind, step, label)

    return build


def _pass(kind: str, step: dict[str, Any], label: str) -> dict[str, Any]:
    """One filter pass: its numbers with defaults filled in, and its plugin resolved."""
    numbers = {
        key: type(default)(parse_number(step.get(key, default), key, label))
        for key, default in DEFAULTS[kind].items()
    }
    key, dll = PLUGINS[kind]

    return {
        "kind": kind,
        **numbers,
        "plugins": {key: require_plugin(dll, f"{label}: {kind} needs")},
    }


BUILDERS: dict[str, Builder] = {kind: _filter_pass(kind) for kind in DEFAULTS}
BUILDERS["denoise"] = denoise
