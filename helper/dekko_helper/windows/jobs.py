"""Several programs that belong together: a command and all it started, or Dekko's own. Windows calls that a job. It has a
name, so another of Dekko's programs can ask whether it still runs, and end it."""
import ctypes
from ctypes import byref
from ctypes import wintypes as w

from .api import function
from .events import full

_make = function("kernel32", "CreateJobObjectW", w.HANDLE, ctypes.c_void_p, w.LPCWSTR)
_open = function("kernel32", "OpenJobObjectW", w.HANDLE, w.DWORD, w.BOOL, w.LPCWSTR)
_take = function("kernel32", "AssignProcessToJobObject", w.BOOL, w.HANDLE, w.HANDLE)
_ask = function("kernel32", "QueryInformationJobObject", w.BOOL, w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD, ctypes.c_void_p)
_set = function("kernel32", "SetInformationJobObject", w.BOOL, w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD)
_end = function("kernel32", "TerminateJobObject", w.BOOL, w.HANDLE, w.UINT)
_close = function("kernel32", "CloseHandle", w.BOOL, w.HANDLE)
_this = function("kernel32", "GetCurrentProcess", w.HANDLE)


class LIMITS(ctypes.Structure):      # JOBOBJECT_EXTENDED_LIMIT_INFORMATION. Only the flags matter here
    _fields_ = [("_", ctypes.c_longlong * 2), ("flags", w.DWORD), ("__", ctypes.c_ubyte * 120)]


class Job:
    def __init__(self, handle):
        self.handle = handle

    @classmethod
    def new(cls, name, ends_with_us=False):
        """None when there is one of this name."""
        handle = _make(None, full(name))
        if ctypes.get_last_error() == 183:
            _close(handle)
            return None
        if ends_with_us:      # when this program ends, however it does, so do the ones in the job
            limits = LIMITS(flags=0x2000)
            _set(handle, 9, byref(limits), ctypes.sizeof(limits))
        return cls(handle)

    @classmethod
    def find(cls, name):
        handle = _open(4 | 8, False, full(name))
        return cls(handle) if handle else None

    def take(self, process=None):
        """A program that was just started, or this one: then also whatever it starts from now on."""
        return bool(_take(self.handle, process if process is not None else _this()))

    def processes(self):
        ids = (ctypes.c_ulonglong * 1025)()      # two counts in the first, then the numbers
        _ask(self.handle, 3, ids, ctypes.sizeof(ids), None)
        return list(ids[1:1 + (ids[0] >> 32)])

    def end(self):
        _end(self.handle, 1)

    def close(self):
        _close(self.handle)


def is_running(name):
    job = Job.find(name)
    if not job:
        return False
    try:
        return bool(job.processes())
    finally:
        job.close()
