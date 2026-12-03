"""Engine preparation before rendering: compile missing TensorRT engines or pick OpenVINO."""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

from .. import runtime
from ..engines.builder import engine_ceiling
from ..engines.fit import Build, build_engine_resilient
from ..errors import CANCELLED, UNAVAILABLE, BackendError
from ..protocol import Channel, Log, Stage

if TYPE_CHECKING:
    import threading
    from collections.abc import Callable, Iterator


def raise_if_cancelled(cancelled: Callable[[], bool]) -> None:
    if cancelled():
        raise BackendError(CANCELLED, "Cancelled by the user")


def prepare_engines(plan: dict[str, Any], channel: Channel, cancel: threading.Event) -> None:
    """Compiles missing engines, then records the vs-mlrt runtime plugin on each inference."""
    job_id = plan["jobId"]

    for inference, label, streams in _inferences(plan):
        if inference["engine"] is None:
            build = Build(
                onnx=Path(inference["onnx"]),
                model_id=inference["modelId"],
                streams=streams,
                on_output=lambda line: channel.send(Log(job_id, line)),
                should_stop=cancel.is_set,
            )
            _compile_or_fallback(inference, label, channel, job_id, build)

        inference["namespace"], inference["plugin"] = _runtime(inference["engine"])


def _runtime(engine: str | None) -> tuple[str, str]:
    """The vs-mlrt plugin a model runs through: TensorRT with an engine, OpenVINO without one."""
    if engine is not None:
        return "trt_rtx", str(runtime.plugin_path("vstrt_rtx.dll"))

    return "ov", str(runtime.plugin_path("vsov.dll"))


def _inferences(plan: dict[str, Any]) -> Iterator[tuple[dict[str, Any], str, int]]:
    """Every inference a plan runs, with what it is called and how many streams feed it."""
    for step in plan["steps"]:
        if "inference" in step:
            yield step["inference"], step["model"], step["streams"]

        if step["kind"] != "restore":
            continue

        if step["denoise"]["enabled"]:
            yield (
                step["denoise"]["inference"],
                step["denoise"]["inference"]["modelId"],
                step["denoise"]["streams"],
            )

        if step["faces"]["enabled"]:
            yield step["faces"]["det"], "YuNet face detection", 1
            yield step["faces"]["face"], "CodeFormer face restoration", 1


def _compile_or_fallback(  # noqa: PLR0913, PLR0917 — internal helper keeping job_id/channel explicit
    inference: dict[str, Any],
    label: str,
    channel: Channel,
    job_id: str,
    build: Build,
) -> None:
    if runtime.trtexec_path() is None:
        if inference.get("tensorrtOnly"):
            raise BackendError(
                UNAVAILABLE,
                f"{label} needs the TensorRT builder, which the runtime does not have",
            )

        channel.send(
            Log(job_id, f"{label}: no TensorRT builder — running through the ONNX runtime (slower)")
        )
        return

    channel.send(Stage(job_id, "engine", f"Compiling engine · {label}"))
    engine = build_engine_resilient(build)

    if build.should_stop is not None:
        raise_if_cancelled(build.should_stop)

    ceiling = engine_ceiling(engine)
    inference["engine"] = str(engine)
    inference["ceiling"] = list(ceiling) if ceiling else None
    channel.send(Log(job_id, f"Engine ready · {engine.name}"))
