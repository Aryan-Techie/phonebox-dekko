"""How Dekko's programs tell each other something: Windows' events, which have a name."""
from ctypes import c_void_p
from ctypes import wintypes as w

from ..common import HOME, number
from .api import function

_make = function("kernel32", "CreateEventW", w.HANDLE, c_void_p, w.BOOL, w.BOOL, w.LPCWSTR)
_open = function("kernel32", "OpenEventW", w.HANDLE, w.DWORD, w.BOOL, w.LPCWSTR)
_set = function("kernel32", "SetEvent", w.BOOL, w.HANDLE)
_wait = function("kernel32", "WaitForSingleObject", w.DWORD, w.HANDLE, w.DWORD)
_close = function("kernel32", "CloseHandle", w.BOOL, w.HANDLE)


def full(name):
    """A name for the whole computer. Another Dekko in another folder, such as one that is tested, has others."""
    return f"Local\\dekko-{number(str(HOME).lower())}-{name}"


class Event:
    """One that can be waited for. `stays`: once told, it stays told."""

    def __init__(self, name=None, stays=True):
        self.handle = _make(None, stays, False, full(name) if name else None)

    def is_set(self):
        return _wait(self.handle, 0) == 0


def tell(name):
    """False when nobody waits for it."""
    handle = _open(2, False, full(name))
    if not handle:
        return False
    _set(handle)
    _close(handle)
    return True
