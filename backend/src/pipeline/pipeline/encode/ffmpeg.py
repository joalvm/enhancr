"""Streaming encode: VSPipe renders the VapourSynth clip as y4m and feeds
ffmpeg through a pipe — inference and encoding overlap, and no frame ever
lands on disk. The mux step afterwards re-attaches audio and subtitles from
the source without re-encoding them."""

from __future__ import annotations

import subprocess
from dataclasses import dataclass
from pathlib import Path

from ... import runtime


@dataclass(frozen=True)
class OutputPlan:
    container: str  # mkv | mp4 | webm
    codec_args: tuple[str, ...]
    quality: int
    bit_depth: str

    def encoder_args(self) -> list[str]:
        codec = " ".join(self.codec_args).format(quality=self.quality)
        return codec.split()


_CODEC_TABLE: dict[str, tuple[str, ...]] = {
    "mkv": ("-c:v", "libx265", "-crf", "{quality}", "-preset", "fast"),
    "mp4": ("-c:v", "libx265", "-crf", "{quality}", "-preset", "fast", "-tag:v", "hvc1"),
    "webm": ("-c:v", "libvpx-vp9", "-crf", "{quality}", "-b:v", "0"),
}

_HW_CODEC_TABLE: dict[str, tuple[str, ...]] = {
    "mkv": ("-c:v", "hevc_nvenc", "-rc", "vbr", "-cq", "{quality}"),
    "mp4": ("-c:v", "hevc_nvenc", "-rc", "vbr", "-cq", "{quality}", "-tag:v", "hvc1"),
    "webm": ("-c:v", "libvpx-vp9", "-crf", "{quality}", "-b:v", "0"),
}


def output_plan(container: str, video_codec: str, quality: int, bit_depth: str, hardware: bool) -> OutputPlan:
    table = _HW_CODEC_TABLE if hardware and video_codec == "auto" else _CODEC_TABLE
    if video_codec in ("av1", "hevc", "h264") and hardware:
        encoder = {"av1": "av1_nvenc", "hevc": "hevc_nvenc", "h264": "h264_nvenc"}[video_codec]
        args = ("-c:v", encoder, "-rc", "vbr", "-cq", "{quality}")
    else:
        args = table[container]
    return OutputPlan(container=container, codec_args=args, quality=quality, bit_depth=bit_depth)


def stream_command(script_path: Path, out_path: Path, plan: OutputPlan) -> list[str]:
    """Full shell pipeline: vspipe → ffmpeg. Run through the shell so the two
    processes overlap exactly like the original enhancr launcher."""
    vspipe = runtime.vspipe_path()
    ffmpeg = runtime.ffmpeg_path()
    codec_args = plan.encoder_args()
    bit = "yuv420p10le" if plan.bit_depth == "10" else "yuv420p"
    return [
        f'"{vspipe}" -c y4m "{script_path}" - -p | '
        f'"{ffmpeg}" -y -loglevel error -i pipe: {" ".join(codec_args)} '
        f'-pix_fmt {bit} "{out_path}"'
    ]


def mux_args(source: Path, enhanced: Path, out_path: Path) -> list[str]:
    """mkvmerge keeps audio, subtitles, fonts and attachments untouched."""
    return ["mkvmerge", "--quiet", "-o", str(out_path), "--no-video",
            str(source), str(enhanced)]
