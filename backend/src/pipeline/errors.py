"""The one failure that crosses the stdio boundary.

A code the caller decides on and a message for the log — mirrors
`backendErrorCodeSchema` in packages/contracts/src/backend-protocol.ts.
"""

from __future__ import annotations

BAD_REQUEST = "bad-request"
UNKNOWN_COMMAND = "unknown-command"
NOT_FOUND = "not-found"
UNAVAILABLE = "unavailable"
BUSY = "busy"
ENGINE_FAILED = "engine-failed"
CANCELLED = "cancelled"
PIPELINE_FAILED = "pipeline-failed"
GPU_MEMORY = "gpu-memory"
DISK_SPACE = "disk-space"
INTERNAL = "internal"


class BackendError(Exception):
    """A failure with a stable code; never lets a bare string cross the boundary."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message

    def as_json(self) -> dict[str, str]:
        return {"code": self.code, "message": self.message}
