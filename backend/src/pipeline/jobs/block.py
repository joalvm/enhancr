"""One block of a medium through the chain: what a project's processed material is made of.

A block renders with its neighbours around it — the models that look at more than one frame need
them — and keeps only its own frames. Two files come out of the same pass: the master, without
loss, that an export is cut from, and a copy the browser plays. The manifest is written last and
all at once: a block is done exactly when its manifest is there.
"""

from __future__ import annotations

import json
import os
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..encode.plan import COPY_QUALITY
from ..errors import BAD_REQUEST, BackendError
from ..protocol import Outlet, Stage
from ..render.blocks import layout, range_of
from ..render.legs import frames_per_frame
from ..render.plan import build_plan
from .legs import legs_of
from .prepare import prepare_engines, raise_if_cancelled
from .stream import RenderContext, render_stream
from .workspaces import discard, open_workspace

if TYPE_CHECKING:
    import threading

    from .stream import Rendered


@dataclass(frozen=True, slots=True)
class BlockFiles:
    """A block's three files, named after its place in the medium."""

    folder: Path
    index: int

    @property
    def master(self) -> Path:
        return self.folder / f"block-{self.index}.mkv"

    @property
    def copy(self) -> Path:
        return self.folder / f"block-{self.index}.copy.mkv"

    @property
    def manifest(self) -> Path:
        return self.folder / f"block-{self.index}.json"

    def leftovers(self) -> list[Path]:
        """What a run that did not end leaves: a half-written master or copy, a manifest whose
        render stopped, the manifest's own temporary file."""
        return list(self.folder.glob(f"block-{self.index}.*"))


def build_block(request: dict[str, Any]) -> dict[str, Any]:
    """The plan a block's render runs on: a job over the stretch the block takes with the context
    its models need, told which frames are its own."""
    frames = _count(request, "frameCount", "frames")
    bounds = layout(
        frames,
        _count(request, "fpsNum", "exact rate"),
        _count(request, "fpsDen", "exact rate"),
    )
    index = request.get("index")

    if isinstance(index, bool) or not isinstance(index, int) or not 0 <= index < len(bounds) - 1:
        raise BackendError(
            BAD_REQUEST,
            f"Block {index!r} is not one of the {len(bounds) - 1} blocks the medium holds",
        )

    taken = range_of(bounds, index)
    plan = build_plan(
        {
            "id": request.get("id"),
            "inputPath": request.get("source"),
            "steps": request.get("steps"),
            "output": {
                "directory": _said(request, "folder"),
                "container": "mkv",
                "videoCodec": "h264",
                "quality": COPY_QUALITY,
                "hardwareEncoder": True,
            },
            "preview": {"start": taken.start - taken.before, "end": taken.end + taken.after},
        }
    )
    plan["block"] = {
        "index": index,
        "recipe": _said(request, "recipe"),
        "start": taken.start,
        "end": taken.end,
    }

    return plan


def run_block(plan: dict[str, Any], channel: Outlet, cancel: threading.Event) -> Path | None:
    """Renders the block and writes its manifest; a run that does not end leaves nothing."""
    job_id = plan["jobId"]
    files = BlockFiles(Path(plan["output"]["directory"]), plan["block"]["index"])
    workspace = open_workspace()

    try:
        raise_if_cancelled(cancel.is_set)
        prepare_engines(plan, channel, cancel)
        files.folder.mkdir(parents=True, exist_ok=True)
        channel.send(Stage(job_id, "render", "Rendering"))
        trim = _trim(plan)
        rendered = render_stream(
            RenderContext(
                plan,
                legs_of(plan),
                workspace,
                files.master,
                channel,
                cancel,
                shutil.disk_usage,
                copy=files.copy,
                trim=trim,
            )
        )
        _write(files.manifest, _manifest(plan["block"], rendered, trim))
    except BaseException:
        for leftover in files.leftovers():
            leftover.unlink(missing_ok=True)

        raise
    finally:
        discard(workspace, job_id, channel)

    return files.master


def _count(request: dict[str, Any], field: str, named: str) -> int:
    value = request.get(field)

    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise BackendError(BAD_REQUEST, f"The medium has no {named} to cut its blocks by")

    return value


def _said(request: dict[str, Any], field: str) -> str:
    value = request.get(field)

    if not isinstance(value, str) or value == "":
        raise BackendError(BAD_REQUEST, f"The block does not say its {field}")

    return value


def _trim(plan: dict[str, Any]) -> tuple[int, int]:
    """The block's own frames as the last leg hands them over: counted in the chain's frames."""
    first, _ = plan["range"]
    times = frames_per_frame(plan["steps"])

    return (
        (plan["block"]["start"] - first) * times,
        (plan["block"]["end"] - first) * times,
    )


def _manifest(block: dict[str, Any], rendered: Rendered, trim: tuple[int, int]) -> dict[str, Any]:
    return {
        "index": block["index"],
        "recipe": block["recipe"],
        "start": block["start"],
        "end": block["end"],
        "frames": trim[1] - trim[0],
        "width": rendered.info.width,
        "height": rendered.info.height,
        "fpsNum": rendered.info.fps_num,
        "fpsDen": rendered.info.fps_den,
    }


def _write(manifest: Path, record: dict[str, Any]) -> None:
    """The manifest lands whole or not at all: whoever finds it finds it finished."""
    pending = manifest.with_name(f"{manifest.name}.tmp")
    pending.write_text(json.dumps(record, indent=2), encoding="utf-8")
    os.replace(pending, manifest)
