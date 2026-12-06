"""Whether a process is still up, asked without touching it.

Windows has no signal 0: `os.kill(pid, 0)` opens the process and ends it. The kernel's own
question — is it there, and has it exited — is the one to ask.
"""

from __future__ import annotations

import ctypes
from ctypes import wintypes

_STILL_ACTIVE = 259
_PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
_ERROR_ACCESS_DENIED = 5


def running(pid: int) -> bool:
    """Whether a process with that id is up; any doubt counts as up."""
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.OpenProcess.restype = wintypes.HANDLE
    kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel32.GetExitCodeProcess.restype = wintypes.BOOL
    kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]

    handle = kernel32.OpenProcess(_PROCESS_QUERY_LIMITED_INFORMATION, False, pid)

    if not handle:
        # No such process — or one that is there and not this process's to ask about.
        return ctypes.get_last_error() == _ERROR_ACCESS_DENIED

    try:
        code = wintypes.DWORD()

        if not kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
            return True

        return code.value == _STILL_ACTIVE
    finally:
        kernel32.CloseHandle(handle)
