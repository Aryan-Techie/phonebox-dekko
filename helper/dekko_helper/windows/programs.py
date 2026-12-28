"""Opening things."""
import ctypes
import os
import subprocess
from ctypes import byref
from ctypes import wintypes as w
from pathlib import Path

from .api import function

_asks = function("shlwapi", "AssocQueryStringW", w.LONG, w.DWORD, w.DWORD, w.LPCWSTR, w.LPCWSTR, w.LPWSTR, ctypes.c_void_p)


def get_ready():
    """Nothing: whoever starts this on Windows knows the desktop."""


def has_app(kind):
    """Whether something opens such files (".md") or addresses ("obsidian"). If not, Windows would ask what should."""
    def about(what):
        text, size = ctypes.create_unicode_buffer(1024), w.DWORD(1024)
        return "" if _asks(0 if kind[0] == "." else 0x1000, what, kind, None, text, byref(size)) else text.value
    return bool(about(4)) and not about(2).lower().endswith("\\openwith.exe")      # its name, its program


def show(what, name):
    """An address, a file or a folder, in whatever usually opens it."""
    os.chdir(Path.home())      # what opens it starts here
    os.startfile(str(what))


def show_task(address):
    """A task's page, or the note it is in. A note is text, whatever it is called: it is never started."""
    if address.startswith("obsidian:") and not has_app("obsidian"):
        from urllib.parse import unquote
        address = unquote(address.partition("path=")[2])
    if not address.startswith(("https:", "obsidian:")) and not (address.lower().endswith((".md", ".txt")) and has_app(Path(address).suffix.lower())):
        return subprocess.Popen([os.path.join(os.environ["SystemRoot"], "System32", "notepad.exe"), address], cwd=Path.home())
    return show(address, "tasks")
