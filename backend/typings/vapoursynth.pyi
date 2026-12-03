"""Minimal type stub for VapourSynth APIs used by pipeline.render."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

RGB: int
GRAY: int
YUV: int
RGBH: int
RGBS: int
GRAYH: int
GRAYS: int
YUV420P8: int
YUV420P10: int
YUV420P16: int
YUV444P16: int

class _ApiVersion:
    api_major: int
    api_minor: int

__api_version__: _ApiVersion

class VideoFormat:
    id: int
    name: str
    color_family: int
    subsampling_w: int
    subsampling_h: int
    bits_per_sample: int

class VideoFrame:
    props: Any
    def copy(self) -> VideoFrame: ...
    def __getitem__(self, index: int) -> Any: ...
    def get_write_array(self, index: int) -> Any: ...

class VideoNode:
    width: int
    height: int
    num_frames: int
    fps_num: int
    fps_den: int
    format: VideoFormat
    fps: Any
    std: Any
    resize: Any
    def get_frame(self, n: int) -> VideoFrame: ...
    def set_output(self, index: int = 0) -> None: ...
    def __getitem__(self, item: Any) -> VideoNode: ...
    def __add__(self, other: VideoNode) -> VideoNode: ...

class _Core:
    num_threads: int
    std: Any
    resize: Any
    misc: Any
    trt: Any
    ort: Any
    akarin: Any
    mv: Any
    f3kdb: Any
    grain: Any
    lsmas: Any
    neo_f3kdb: Any
    neo_mv: Any
    neo_fft3d: Any
    def get_video_format(self, format_id: int) -> VideoFormat: ...
    def __getattr__(self, name: str) -> Any: ...

core: _Core
FrameEval = Callable[..., VideoNode]
