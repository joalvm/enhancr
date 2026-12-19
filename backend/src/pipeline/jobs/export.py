"""An export: the project as one file — every clip's stretch on the canvas, its sound cut, once.

Building the plan is checking the project: its media have to be the size and the rate of its
canvas, and every block a clip with improvements is cut from has to be processed already — an
export never processes anything. Running it composes the canvas, encodes it once with its sound,
and leaves nothing behind when it fails or is stopped.
"""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..encode.cut import Heard
from ..errors import BAD_REQUEST, NOT_FOUND, BackendError
from ..protocol import Log, Outlet, Stage
from ..render.blocks import blocks_between, layout
from ..render.plan import reader
from ..render.plan_inputs import parse_output
from ..render.timeline import block_stretches, clips_of
from ..system import probe
from .block import BlockFiles
from .compose import Export, compose
from .control import held_tree
from .final_file import target
from .prepare import raise_if_cancelled
from .workspaces import discard, open_workspace

if TYPE_CHECKING:
    import threading
    from collections.abc import Sequence

    from ..render.timeline import Clip
    from ..system.probe import Sound


@dataclass(frozen=True, slots=True)
class _Masters:
    """A medium's processed blocks: where their masters are and how the medium was cut into them."""

    folder: Path
    name: str
    bounds: list[int]
    times: int  # the frames the chain makes of one of the medium


def build_export(request: dict[str, Any]) -> dict[str, Any]:
    """The plan an export runs on — the canvas, the stretches of file every clip is read from and
    the sound — or a refusal that says what the project lacks."""
    export_id = request.get("id")
    project = request.get("project")
    clips = clips_of(project) if isinstance(project, dict) else []

    if not isinstance(export_id, str) or export_id == "":
        raise BackendError(BAD_REQUEST, "The export has no id")

    if not isinstance(project, dict):
        raise BackendError(BAD_REQUEST, "The export names no project")

    if not clips:
        raise BackendError(BAD_REQUEST, "The project has no clips to export")

    media = _used_media(clips, project)
    shots, times = _shots(clips, media, project["steps"], request.get("processed"))
    heard, sound = _heard(clips, media)
    canvas = project["canvas"]
    first = media[clips[0].media_id]

    return {
        "jobId": export_id,
        "source": first["path"],
        "canvas": {
            "width": canvas["width"],
            "height": canvas["height"],
            "fpsNum": canvas["fpsNum"] * times,
            "fpsDen": canvas["fpsDen"],
        },
        "shots": shots,
        "heard": [asdict(one) for one in heard],
        "sound": asdict(sound) if sound is not None else None,
        "output": parse_output(project.get("output"), Path(first["path"])),
        "plugins": reader(),
    }


def run_export(plan: dict[str, Any], channel: Outlet, cancel: threading.Event) -> Path:
    """Composes the project into its file. A run that does not end leaves nothing — no
    half-written file under the name a whole one will take."""
    job_id = plan["jobId"]
    output = plan["output"]
    workspace = open_workspace()
    final = target(Path(output["directory"]), Path(plan["source"]).stem, output["container"])
    part = final.with_name(f"{final.stem}.part.mkv")

    try:
        raise_if_cancelled(cancel.is_set)
        channel.send(Stage(job_id, "render", "Composing"))

        with held_tree(cancel) as tree:
            compose(Export(plan, workspace, part, (channel, job_id), cancel), tree)

        os.replace(part, final)
        channel.send(Log(job_id, f"Saved to {final}"))
    except BaseException:
        for leftover in (part, final):
            leftover.unlink(missing_ok=True)

        raise
    finally:
        discard(workspace, job_id, channel)

    return final


def _used_media(clips: Sequence[Clip], project: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """The media the clips cut from, in the order they are first cut. Each has to be the canvas's
    own size and rate: the canvas is one frame every clip is painted on."""
    canvas = project["canvas"]
    media = {item["id"]: item for item in project["media"]}

    for clip in clips:
        item = media.get(clip.media_id)

        if item is None:
            raise BackendError(BAD_REQUEST, "A clip names a media the project does not have")

        if _shape(item) != _shape(canvas):
            raise BackendError(
                BAD_REQUEST,
                f"{item['name']} is {_shape(item)} and the canvas is {_shape(canvas)} "
                "— a project cannot mix them",
            )

    return {clip.media_id: media[clip.media_id] for clip in clips}


def _shape(medium: dict[str, Any]) -> str:
    rate = medium["fpsNum"] if medium["fpsDen"] == 1 else f"{medium['fpsNum']}/{medium['fpsDen']}"
    return f"{medium['width']}×{medium['height']} at {rate} fps"


def _shots(
    clips: Sequence[Clip],
    media: dict[str, dict[str, Any]],
    steps: list[Any],
    processed: Any,
) -> tuple[list[dict[str, Any]], int]:
    """What every clip is read from — its medium itself when the project only cuts, the masters of
    its blocks when it improves — and how many frames the chain makes of one of the medium."""
    if not steps:
        whole = [_whole(clip, media[clip.media_id]) for clip in clips]
        return whole, 1

    masters: dict[str, _Masters] = {}
    shots: list[dict[str, Any]] = []

    for clip in clips:
        if clip.media_id not in masters:
            masters[clip.media_id] = _masters(media[clip.media_id], processed, clip)

        shots += _cut(clip, masters[clip.media_id])

    return shots, next(iter(masters.values())).times


def _whole(clip: Clip, item: dict[str, Any]) -> dict[str, Any]:
    return _shot(item["path"], clip.source_start, clip.source_end - clip.source_start, clip.framing)


def _masters(item: dict[str, Any], processed: Any, clip: Clip) -> _Masters:
    """A medium's blocks as they are on disk. How many frames the chain makes of one is read off
    the first block the clip needs: the masters are the chain's own account."""
    bounds = layout(item["frameCount"], item["fpsNum"], item["fpsDen"])
    folder = Path(_folder(processed, item))
    first = blocks_between(bounds, clip.source_start, clip.source_end)[0]
    manifest = _manifest(BlockFiles(folder, first), item["name"])

    return _Masters(
        folder, item["name"], bounds, manifest["frames"] // (manifest["end"] - manifest["start"])
    )


def _cut(clip: Clip, masters: _Masters) -> list[dict[str, Any]]:
    """The stretches of the medium's masters that the clip takes, in order."""
    wanted = blocks_between(masters.bounds, clip.source_start, clip.source_end)

    for index in wanted:
        _manifest(BlockFiles(masters.folder, index), masters.name)

    taken = block_stretches(masters.bounds, clip.source_start, clip.source_end, masters.times)

    return [
        _shot(
            str(BlockFiles(masters.folder, index).master),
            stretch.first,
            stretch.count,
            clip.framing,
        )
        for index, stretch in zip(wanted, taken, strict=True)
    ]


def _shot(path: str, first: int, count: int, framing: Any) -> dict[str, Any]:
    return {
        "path": path,
        "first": first,
        "count": count,
        "framing": {"zoom": framing.zoom, "x": framing.x, "y": framing.y},
    }


def _folder(processed: Any, item: dict[str, Any]) -> str:
    """Where a medium's processed blocks live. A project that improves its clips cannot export a
    medium nothing was processed into."""
    said = processed.get(item["id"]) if isinstance(processed, dict) else None

    if not isinstance(said, str) or said == "":
        raise BackendError(
            BAD_REQUEST, f"{item['name']} has improvements and no processed material to cut from"
        )

    return said


def _manifest(files: BlockFiles, medium: str) -> dict[str, Any]:
    """A block's manifest: a block is done exactly when it is there."""
    if not files.manifest.exists():
        raise BackendError(NOT_FOUND, f"Block {files.index} of {medium} is not processed yet")

    return json.loads(files.manifest.read_text(encoding="utf-8"))


def _heard(
    clips: Sequence[Clip], media: dict[str, dict[str, Any]]
) -> tuple[list[Heard], Sound | None]:
    """The sound of every clip — a stretch of its medium's, or silence where it has none — and
    the one format they are all brought to: the first medium's that has any."""
    sounds = {
        media_id: probe.sound(probe.read(Path(item["path"]))) for media_id, item in media.items()
    }
    heard = [_stretch_of(clip, media[clip.media_id], sounds[clip.media_id]) for clip in clips]

    return heard, next((one for one in sounds.values() if one is not None), None)


def _stretch_of(clip: Clip, item: dict[str, Any], sound: Sound | None) -> Heard:
    """A clip's sound: the seconds of its medium it shows, or silence when the medium has none."""
    seconds = clip.source_start * item["fpsDen"] / item["fpsNum"]

    return Heard(
        seconds,
        clip.source_end * item["fpsDen"] / item["fpsNum"],
        item["path"] if sound is not None else None,
    )
