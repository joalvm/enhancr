"""Ties a render's processes to the backend's own life.

On Windows a killed parent does not take its children along: VSPipe and
ffmpeg outlive a backend that is killed or an app that quits. A job object
with KILL_ON_JOB_CLOSE does — its handle closes when the backend goes, and
every process inside goes with it. Closing it on purpose is also how a
cancel stops a render at once.
"""

from __future__ import annotations

import ctypes
from ctypes import wintypes
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    import subprocess

_JOB_OBJECT_BASIC_PROCESS_ID_LIST = 3
_JOB_OBJECT_EXTENDED_LIMIT_INFORMATION = 9
_JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000
_PROCESS_SET_QUOTA = 0x0100
_PROCESS_TERMINATE = 0x0001
_PROCESS_SUSPEND_RESUME = 0x0800
_MAX_LISTED = 64


class _BasicLimitInformation(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class _IoCounters(ctypes.Structure):
    _fields_ = [
        (name, ctypes.c_uint64)
        for name in (
            "ReadOperationCount",
            "WriteOperationCount",
            "OtherOperationCount",
            "ReadTransferCount",
            "WriteTransferCount",
            "OtherTransferCount",
        )
    ]


class _ExtendedLimitInformation(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _BasicLimitInformation),
        ("IoInfo", _IoCounters),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


class _ProcessIdList(ctypes.Structure):
    _fields_ = [
        ("NumberOfAssignedProcesses", wintypes.DWORD),
        ("NumberOfProcessIdsInList", wintypes.DWORD),
        ("ProcessIdList", ctypes.c_size_t * _MAX_LISTED),
    ]


class ProcessTree:
    """Every process added here dies when `close()` runs or the backend does.

    `suspend()` freezes every process inside where it stands — and any added
    while it is frozen — until `resume()`: how a paused queue holds its job."""

    def __init__(self) -> None:
        self._kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        self._kernel32.CreateJobObjectW.restype = wintypes.HANDLE
        self._kernel32.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
        self._kernel32.SetInformationJobObject.argtypes = [
            wintypes.HANDLE,
            ctypes.c_int,
            ctypes.c_void_p,
            wintypes.DWORD,
        ]
        self._kernel32.OpenProcess.restype = wintypes.HANDLE
        self._kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        self._kernel32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
        self._kernel32.CloseHandle.argtypes = [wintypes.HANDLE]

        self._kernel32.QueryInformationJobObject.argtypes = [
            wintypes.HANDLE,
            ctypes.c_int,
            ctypes.c_void_p,
            wintypes.DWORD,
            ctypes.c_void_p,
        ]
        self._ntdll = ctypes.WinDLL("ntdll")
        self._suspended = False

        self._job = self._kernel32.CreateJobObjectW(None, None)
        if not self._job:
            raise ctypes.WinError(ctypes.get_last_error())

        limits = _ExtendedLimitInformation()
        limits.BasicLimitInformation.LimitFlags = _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE

        if not self._kernel32.SetInformationJobObject(
            self._job,
            _JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,
            ctypes.byref(limits),
            ctypes.sizeof(limits),
        ):
            raise ctypes.WinError(ctypes.get_last_error())

    def add(self, process: subprocess.Popen[Any]) -> None:
        handle = self._kernel32.OpenProcess(
            _PROCESS_SET_QUOTA | _PROCESS_TERMINATE, False, process.pid
        )

        if not handle:
            if process.poll() is not None:
                return  # it already finished — nothing left to tie

            raise ctypes.WinError(ctypes.get_last_error())

        try:
            assigned = self._kernel32.AssignProcessToJobObject(self._job, handle)
            if not assigned and process.poll() is None:
                raise ctypes.WinError(ctypes.get_last_error())
        finally:
            self._kernel32.CloseHandle(handle)

        if self._suspended:
            self._each([process.pid], "NtSuspendProcess")

    def suspend(self) -> None:
        """Freezes every process inside; idempotent."""
        if not self._suspended:
            self._suspended = True
            self._each(self._pids(), "NtSuspendProcess")

    def resume(self) -> None:
        """Lets every frozen process go on from where it stood; idempotent."""
        if self._suspended:
            self._suspended = False
            self._each(self._pids(), "NtResumeProcess")

    def _pids(self) -> list[int]:
        if not self._job:
            return []

        listed = _ProcessIdList()
        if not self._kernel32.QueryInformationJobObject(
            self._job,
            _JOB_OBJECT_BASIC_PROCESS_ID_LIST,
            ctypes.byref(listed),
            ctypes.sizeof(listed),
            None,
        ):
            return []

        return [int(pid) for pid in listed.ProcessIdList[: listed.NumberOfProcessIdsInList]]

    def _each(self, pids: list[int], call: str) -> None:
        for pid in pids:
            handle = self._kernel32.OpenProcess(_PROCESS_SUSPEND_RESUME, False, pid)
            if not handle:
                continue  # it finished in between: nothing left to hold

            try:
                getattr(self._ntdll, call)(handle)
            finally:
                self._kernel32.CloseHandle(handle)

    def close(self) -> None:
        """Kills everything inside; safe to call more than once."""
        if self._job:
            self._kernel32.CloseHandle(self._job)
            self._job = None
