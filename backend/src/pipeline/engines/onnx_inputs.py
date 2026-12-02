"""Minimal ONNX graph-input reader — stdlib only.

Parses just enough of the protobuf wire format to list a model's inputs with
their declared element type and dimensions (static ints or dynamic param
names). The engine builder uses this to emit per-input shape profiles for any
ONNX the user drops in — single-input upscales and multi-input RIFE alike —
instead of hardcoding known model families.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

ELEM_FLOAT16 = 10
ELEM_FLOAT32 = 1


@dataclass
class InputInfo:
    name: str
    dims: list  # int (static), str (dynamic param) or None (unknown)
    elem_type: int = ELEM_FLOAT32


def _varint(buf: bytes, pos: int) -> tuple[int, int]:
    value = 0
    shift = 0
    while True:
        byte = buf[pos]
        pos += 1
        value |= (byte & 0x7F) << shift
        if not byte & 0x80:
            return value, pos
        shift += 7


def _skip(buf: bytes, pos: int, wire: int) -> int:
    if wire == 0:
        _, pos = _varint(buf, pos)
        return pos
    if wire == 1:
        return pos + 8
    if wire == 5:
        return pos + 4
    if wire == 2:
        length, pos = _varint(buf, pos)
        return pos + length
    raise ValueError(f"unsupported wire type {wire}")


def _walk(buf: bytes, start: int, end: int):
    """Yield (field, wire, start, end) for each field of one message.

    For length-delimited fields start/end bound the payload; for varints
    start is the decoded value and end marks the position after it."""
    pos = start
    while pos < end:
        key, pos = _varint(buf, pos)
        field, wire = key >> 3, key & 7
        if wire in (0, 1, 5):
            value, after = _varint(buf, pos) if wire == 0 else (None, pos + {1: 8, 5: 4}[wire])
            yield field, wire, value, after
            pos = after
        elif wire == 2:
            length, payload = _varint(buf, pos)
            yield field, wire, payload, payload + length
            pos = payload + length
        else:
            raise ValueError(f"unsupported wire type {wire}")


def _submessage(buf: bytes, start: int, end: int, want: int):
    for field, wire, s, e in _walk(buf, start, end):
        if field == want and wire == 2:
            return s, e
    return None


def _string(buf: bytes, start: int, end: int, want: int) -> str | None:
    for field, wire, s, e in _walk(buf, start, end):
        if field == want and wire == 2:
            return buf[s:e].decode("utf-8", "replace")
    return None


def _dim(buf: bytes, start: int, end: int):
    """One Dimension: dim_value (varint) wins, else dim_param (string).

    -1 encodes a dynamic axis; the unsigned varint decode shows it as 2**64-1
    — map anything outside signed 64-bit range (or negative) to None."""
    value = None
    param = None
    for field, wire, s, e in _walk(buf, start, end):
        if field == 1 and wire == 0:
            value = s if 0 <= s < 2**63 else None
        elif field == 2 and wire == 2:
            param = buf[s:e].decode("utf-8", "replace")
    return value if value is not None else param


def inputs(onnx_path: Path) -> list[InputInfo]:
    """Declared graph inputs of an ONNX model, in graph order."""
    return _value_infos(onnx_path, 11)  # GraphProto.input


def takes_half(model_inputs: list[InputInfo]) -> bool:
    """Whether the model declares float16 inputs (vs-mlrt expects RGBH/GRAYH clips for these)."""
    return any(info.elem_type == ELEM_FLOAT16 for info in model_inputs)


def fixed_size(model_inputs: list[InputInfo]) -> tuple[int, int] | None:
    """(height, width) the first rank-4 input insists on.

    A model with static spatial dims (a 512×512 face restorer) cannot take a
    whole frame of any size; None means the model accepts any dimensions."""
    for info in model_inputs:
        dims = info.dims
        if len(dims) != 4:
            continue

        height, width = dims[2], dims[3]
        if isinstance(height, int) and isinstance(width, int):
            return height, width

        return None

    return None


def _value_infos(onnx_path: Path, field: int) -> list[InputInfo]:
    buf = Path(onnx_path).read_bytes()
    graph = _submessage(buf, 0, len(buf), 7)  # ModelProto.graph
    if graph is None:
        raise ValueError(f"not an ONNX model — no graph field: {onnx_path}")

    result: list[InputInfo] = []
    for gfield, wire, s, e in _walk(buf, graph[0], graph[1]):
        if gfield != field or wire != 2:  # ValueInfoProto
            continue
        name = _string(buf, s, e, 1) or "?"
        elem_type = ELEM_FLOAT32
        dims: list = []
        declared = _submessage(buf, s, e, 2)  # ValueInfoProto.type (TypeProto)
        tensor = _submessage(buf, declared[0], declared[1], 1) if declared else None
        if tensor is not None:  # TypeProto.tensor_type
            for tfield, twire, ts, te in _walk(buf, tensor[0], tensor[1]):
                if tfield == 1 and twire == 0:
                    elem_type = ts
                elif tfield == 2 and twire == 2:  # Tensor.shape
                    for dfield, dwire, ds, de in _walk(buf, ts, te):
                        if dfield == 1 and dwire == 2:
                            dims.append(_dim(buf, ds, de))
        result.append(InputInfo(name=name, dims=dims, elem_type=elem_type))
    return result
