"""Entry point: `python -m pipeline`.

One JSONL loop over stdio. Requests dispatch through the command table;
anything unknown answers with a clean error instead of crashing the loop,
because a dead backend means a dead queue.
"""

from __future__ import annotations

import signal
import sys

from .jobs import runner
from .models.catalog import list_models, model_file
from .protocol import Response, emit, parse_request
from .system.info import system_info

# Progress/log/done callbacks forward straight onto the stdout line codec.
def _emit_event(event) -> None:
    emit(event)


def handle(cmd: str, payload: dict) -> object:
    if cmd == "shutdown":
        return None
    if cmd == "system.info":
        return system_info()
    if cmd == "models.list":
        return list_models()
    if cmd == "job.run":
        runner.run(payload["spec"], _emit_event)
        return None
    if cmd == "job.cancel":
        runner.cancel(payload["jobId"])
        return None
    if cmd == "engine.build":
        from .pipeline.engines.builder import build_engine_resilient

        onnx = payload.get("onnx") or model_file(payload["modelId"])
        out = build_engine_resilient(
            onnx_path=onnx,
            model_id=payload["modelId"],
            fp16=bool(payload.get("fp16", True)),
            max_shape=payload.get("maxShape", "4096x4096"),
        )
        return {"engine": str(out)}
    if cmd == "engine.list":
        from .pipeline.engines.builder import engine_cache_dir

        return {"dir": str(engine_cache_dir())}
    if cmd == "media.probe":
        from .system.probe import probe_video

        return probe_video(payload["path"])
    raise KeyError(cmd)


def main() -> int:
    signal.signal(signal.SIGINT, signal.SIG_IGN)  # lifetime owned by the main process

    for raw in sys.stdin:
        request = parse_request(raw)
        if request is None:
            continue
        try:
            result = handle(request.cmd, request.payload)
            emit(Response(id=request.id, ok=True, result=result))
        except KeyError as error:
            emit(Response(id=request.id, ok=False, error=f"Unknown command: {error}"))
        except Exception as error:  # noqa: BLE001 — one failed command must not kill the loop
            emit(Response(id=request.id, ok=False, error=str(error)))
        if request.cmd == "shutdown":
            return 0

    return 0


if __name__ == "__main__":
    sys.exit(main())
