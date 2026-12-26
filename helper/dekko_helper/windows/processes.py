"""What runs, and what started it."""
import ctypes
from ctypes import byref
from ctypes import wintypes as w

from .api import function


class _Entry(ctypes.Structure):
    _fields_ = [("size", w.DWORD), ("uses", w.DWORD), ("process", w.DWORD), ("heap", ctypes.c_size_t), ("module", w.DWORD), ("threads", w.DWORD),
                ("parent", w.DWORD), ("priority", w.LONG), ("flags", w.DWORD), ("name", w.WCHAR * 260)]


_list = function("kernel32", "CreateToolhelp32Snapshot", w.HANDLE, w.DWORD, w.DWORD)
_first = function("kernel32", "Process32FirstW", w.BOOL, w.HANDLE, ctypes.POINTER(_Entry))
_next = function("kernel32", "Process32NextW", w.BOOL, w.HANDLE, ctypes.POINTER(_Entry))
_close = function("kernel32", "CloseHandle", w.BOOL, w.HANDLE)


def parents():
    """The Explorer starts most programs, but none of its windows shows what runs in them, so nothing is looked for beyond it."""
    found, entry, handle = {}, _Entry(size=ctypes.sizeof(_Entry)), _list(2, 0)
    more, explorers = _first(handle, byref(entry)), set()
    while more:
        found[entry.process] = entry.parent
        if entry.name.lower() == "explorer.exe":
            explorers.add(entry.process)
        more = _next(handle, byref(entry))
    _close(handle)
    return {process: 0 if parent in explorers else parent for process, parent in found.items()}


def named(name):
    return []


def folder(process):
    """Windows tells nobody."""


def environment(process):
    """Windows tells nobody. There is no tmux there either."""
    return {}


words = named
