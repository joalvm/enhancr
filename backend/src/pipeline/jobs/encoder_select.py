"""Choosing how a file is written: the first encoder and pixel format that work, and its options."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from ..encode import encoders
from ..encode.plan import choose_pix_fmt, encode_args, encoder_candidates, pix_fmt
from ..errors import UNAVAILABLE, BackendError
from ..protocol import Log, Outlet

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path

    from .progress import Info


def pick_encoder(  # noqa: PLR0913 — what is written, with what, for which clip, told to whom
    ffmpeg: Path,
    candidates: Sequence[str],
    info: Info,
    sink: tuple[Outlet, str],
    *,
    pixel_format: str | None = None,
) -> tuple[str, str]:
    """The first of the `candidates` this machine can really use for the clip, and its format.

    The file has the clip's own format unless `pixel_format` names another: the copy of a block
    is written in the 8-bit 4:2:0 every browser plays."""
    channel, job_id = sink
    wanted = pixel_format if pixel_format is not None else pix_fmt(info.format)

    for name in candidates:
        written = choose_pix_fmt(wanted, encoders.pixel_formats(ffmpeg, name))

        if not encoders.works(ffmpeg, name, info.width, info.height, written):
            continue

        _log_choice(channel, job_id, (candidates[0], name), (wanted, written), info)
        return name, written

    tried = ", ".join(candidates)
    raise BackendError(
        UNAVAILABLE,
        f"no encoder on this machine can write {info.width}×{info.height}: tried {tried}",
    )


def write_file(
    ffmpeg: Path, output: dict[str, Any], info: Info, sink: tuple[Outlet, str]
) -> tuple[list[str], str]:
    """How the file a person asked for is written: the options of the encoder this machine has
    for it, and the codec family that encoder writes."""
    encoder, pixel_format = pick_encoder(
        ffmpeg,
        encoder_candidates(output["container"], output["videoCodec"], output["hardwareEncoder"]),
        info,
        sink,
    )

    return encode_args(encoder, output["quality"], pixel_format), codec_family(encoder)


def codec_family(encoder: str) -> str:
    for family in ("hevc", "h264", "av1"):
        if family in encoder:
            return family

    return "vp9"


def _log_choice(  # noqa: PLR0913, PLR0917 — internal logging helper
    channel: Outlet,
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
