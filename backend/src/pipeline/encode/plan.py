"""Choosing how a file is written — pure: what ffmpeg reported in, argv out.

The encoder is whichever the machine has for what the job asked; the pixel
format is the source's own whenever the encoder can write it; the color tags
are the ones the source declared — all but the range, which is the limited one
the chain writes. Nothing here assumes a format.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from ..errors import UNAVAILABLE, BackendError

if TYPE_CHECKING:
    from collections.abc import Collection

NVENC = {"hevc": "hevc_nvenc", "h264": "h264_nvenc", "av1": "av1_nvenc"}
SOFTWARE = {"hevc": "libx265", "h264": "libx264", "av1": "libsvtav1"}
CODEC_ORDER = ("hevc", "h264", "av1")

# What the copy of a block is written with. H.264 in 8-bit 4:2:0 is what every browser plays, so
# no other codec stands in when the card's encoder cannot take the frame — only the software one.
# Its quality is a preview's: the master beside it is what an export is cut from.
COPY_ENCODERS = ("h264_nvenc", "libx264")
COPY_PIXEL_FORMAT = "yuv420p"
COPY_QUALITY = 20

# VapourSynth format → the name ffmpeg gives the same layout.
PIXEL_FORMATS = {
    f"YUV{layout}P{depth}": f"yuv{layout}p" + ("" if depth == 8 else f"{depth}le")
    for layout in ("420", "422", "444")
    for depth in (8, 10, 12, 14, 16)
}

MATRICES = {
    "709": "bt709",
    "470bg": "bt470bg",
    "170m": "smpte170m",
    "240": "smpte240m",
    "fcc": "fcc",
    "2020nonlinear": "bt2020nc",
    "2020linear": "bt2020c",
    "chromancl": "chroma-derived-nc",
    "chromacl": "chroma-derived-c",
}
TRANSFERS = {
    1: "bt709",
    4: "bt470m",
    5: "bt470bg",
    6: "smpte170m",
    7: "smpte240m",
    8: "linear",
    13: "iec61966-2-1",
    16: "smpte2084",
    18: "arib-std-b67",
}
PRIMARIES = {
    1: "bt709",
    4: "bt470m",
    5: "bt470bg",
    6: "smpte170m",
    7: "smpte240m",
    8: "film",
    9: "bt2020",
    10: "smpte431",
    11: "smpte432",
    12: "ebu3213",
}
# The filter that tells ffmpeg the range of the frames coming in the pipe.
#
# The chain works in RGB, and VapourSynth writes limited-range YUV on the way back — whatever the
# source was tagged with. The pipe says no range of its own: told, ffmpeg only tags the file and
# leaves every sample as the chain made it; left to guess, it converts them against the tag.
RANGE_IN = "setrange=tv"


def encoder_candidates(container: str, codec: str, hardware: bool) -> list[str]:
    """Encoders to try for what the job asked, best first.

    Being listed is not being capable — a GPU without AV1 still lists
    `av1_nvenc`, and NVENC refuses frames under its minimum size — so the
    caller probes each one before trusting it."""
    if container == "webm":
        # WebM holds AV1 and VP9 only.
        return (["av1_nvenc"] if hardware else []) + ["libsvtav1", "libvpx-vp9"]

    wanted = (
        ("hevc", "h264", "av1")
        if codec == "auto"
        else (codec, *tuple(c for c in CODEC_ORDER if c != codec))
    )

    return ([NVENC[c] for c in wanted] if hardware else []) + [SOFTWARE[c] for c in wanted]


def pix_fmt(format_name: str) -> str:
    try:
        return PIXEL_FORMATS[format_name]
    except KeyError as error:
        raise BackendError(UNAVAILABLE, f"unknown output format {format_name!r}") from error


def choose_pix_fmt(wanted: str, supported: Collection[str]) -> str:
    """The source's format when the encoder writes it; the closest it does otherwise.

    Depth is kept before chroma resolution: a 10-bit 4:2:2 file on an encoder
    without 4:2:2 becomes 10-bit 4:2:0, not 8-bit 4:2:2."""
    if wanted in supported:
        return wanted

    chroma = wanted[3:6]
    depth = 8 if wanted.endswith("p") else int(wanted[len("yuv420p") : -2])
    same_depth = "yuv420p10le" if depth > 8 else "yuv420p"
    fallbacks = (f"yuv{chroma}p", same_depth, "p010le", "yuv420p")

    for candidate in fallbacks:
        if candidate in supported:
            return candidate

    return next(iter(sorted(supported)), wanted)


def color_args(matrix: str, transfer: int | None, primaries: int | None) -> list[str]:
    """Tags the file carries so every player shows the colors the source had.

    The range is always the limited one: see `RANGE_IN` for why the source's own says nothing
    about what the chain writes."""
    args: list[str] = []

    if matrix in MATRICES:
        args += ["-colorspace", MATRICES[matrix]]

    if transfer is not None and transfer in TRANSFERS:
        args += ["-color_trc", TRANSFERS[transfer]]

    if primaries is not None and primaries in PRIMARIES:
        args += ["-color_primaries", PRIMARIES[primaries]]

    return [*args, "-color_range", "tv"]


def encode_args(encoder: str, quality: int, pixel_format: str) -> list[str]:
    return ["-c:v", encoder, *_quality_args(encoder, quality), "-pix_fmt", pixel_format]


def _quality_args(encoder: str, quality: int) -> tuple[str, ...]:
    if encoder.endswith("_nvenc"):
        return ("-rc", "vbr", "-cq", str(quality))
    if encoder == "libsvtav1":
        # SVT-AV1's scale runs 1–63 and sits about twelve points above x265's for the same look.
        return ("-crf", str(min(63, quality + 12)), "-preset", "8")
    if encoder == "libvpx-vp9":
        return ("-crf", str(quality), "-b:v", "0", "-deadline", "good", "-cpu-used", "2")

    return ("-crf", str(quality), "-preset", "fast")
