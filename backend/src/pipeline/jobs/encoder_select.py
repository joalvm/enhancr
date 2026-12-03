"""Encoder selection for streaming renders: picks the first encoder and pixel format that works."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from ..encode import encoders
from ..encode.plan import choose_pix_fmt, encoder_candidates, pix_fmt
from ..errors import UNAVAILABLE, BackendError
from ..protocol import Channel, Log

if TYPE_CHECKING:
    from pathlib import Path

    from .progress import Info


def pick_encoder(
    ffmpeg: Path,
    output: dict[str, Any],
    info: Info,
    sink: tuple[Channel, str],
) -> tuple[str, str]:
    """First encoder this machine can really use for the clip, and its pixel format."""
    channel, job_id = sink
    candidates = encoder_candidates(
        output["container"], output["videoCodec"], output["hardwareEncoder"]
    )
    wanted = pix_fmt(info.format)

    for name in candidates:
        pixel_format = choose_pix_fmt(wanted, encoders.pixel_formats(ffmpeg, name))
        if not encoders.works(ffmpeg, name, info.width, info.height, pixel_format):
            continue

        _log_choice(channel, job_id, (candidates[0], name), (wanted, pixel_format), info)
        return name, pixel_format

    tried = ", ".join(candidates)
    raise BackendError(
        UNAVAILABLE,
        f"no encoder on this machine can write {info.width}×{info.height}: tried {tried}",
    )


def codec_family(encoder: str) -> str:
    for family in ("hevc", "h264", "av1"):
        if family in encoder:
            return family

    return "vp9"


def _log_choice(  # noqa: PLR0913, PLR0917 — internal logging helper
    channel: Channel,
    job_id: str,
    names: tuple[str, str],
    formats: tuple[str, str],
    info: Info,
) -> None:
    preferred, chosen = names
    wanted, actual = formats

    if chosen != preferred:
        channel.send(
            Log(
                job_id,
                f"{preferred} cannot encode {info.width}×{info.height} on this machine "
                f"— using {chosen}",
            )
        )

    if actual != wanted:
        channel.send(Log(job_id, f"{chosen} cannot write {wanted} — writing {actual} instead"))
