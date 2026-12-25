"""The buttons on the controls page."""
import ctypes
import os
import subprocess
import sys
import time
import winreg
from ctypes import byref
from ctypes import wintypes as w
from pathlib import Path

from ..common import STATE
from . import events, jobs
from .api import create, function, guid
from .recorder import JOB, RUNS, STOP

QUIET = ("f53321fa-34f8-4b7f-b9a3-361877cb94cf", "6bff4732-81ec-4ffb-ae67-b6c1bc29631f", 4)      # what the bell in the corner uses; it is not documented
LOUD, SILENT = "Microsoft.QuietHoursProfile.Unrestricted", "Microsoft.QuietHoursProfile.PriorityOnly"
SCREENSHOTS, PICTURES = guid("b7bede81-df94-4682-a7d8-57a52620b86f"), guid("33e28130-4e1e-4676-835a-98395c3bc3bb")


# ---- lock, sleep, screen saver

def lock():
    function("user32", "LockWorkStation", w.BOOL)()


def is_locked(desktop):
    """Windows' own word for this session."""
    data, size = ctypes.c_void_p(), w.DWORD()
    if not function("wtsapi32", "WTSQuerySessionInformationW", w.BOOL, w.HANDLE, w.DWORD, w.DWORD, ctypes.c_void_p, ctypes.c_void_p)(None, 0xFFFFFFFF, 25, byref(data), byref(size)):
        return False
    try:
        return size.value >= 20 and (w.LONG * 5).from_address(data.value)[4] == 0
    finally:
        function("wtsapi32", "WTSFreeMemory", None, ctypes.c_void_p)(data)


def _tell_windows(what, how):
    """The commands of a window's own menu that are for the whole computer. Sent to a window nobody sees: sent to all, each
    of them would do it once more."""
    window = function("user32", "CreateWindowExW", w.HWND, w.DWORD, w.LPCWSTR, w.LPCWSTR, w.DWORD, *[ctypes.c_int] * 4, w.HWND, w.HMENU, w.HINSTANCE, w.LPVOID)(
        0, "STATIC", "", 0x80000000, 0, 0, 0, 0, None, None, None, None)
    if window:
        function("user32", "SendMessageW", ctypes.c_ssize_t, w.HWND, w.UINT, w.WPARAM, w.LPARAM)(window, 0x112, what, how)
        function("user32", "DestroyWindow", w.BOOL, w.HWND)(window)


def screen_saver():
    """Hardly any computer has one today. Then the lock does what it was for."""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Control Panel\Desktop") as entry:
            chosen = winreg.QueryValueEx(entry, "SCRNSAVE.EXE")[0]
    except OSError:
        chosen = ""
    _tell_windows(0xF140, 0) if chosen else lock()


def sleep():
    """A computer that sleeps like a phone (AoAc, byte 20) goes to sleep when its screens go off. One that cannot sleep at all
    (S1 to S3, bytes 3 to 5, and S4) at least does that."""
    able = ctypes.create_string_buffer(76)
    function("powrprof", "GetPwrCapabilities", w.BOOLEAN, ctypes.c_void_p)(able)
    if able.raw[20] or not any(able.raw[3:7]):
        _tell_windows(0xF170, 2)
    else:
        function("powrprof", "SetSuspendState", w.BOOLEAN, w.BOOLEAN, w.BOOLEAN, w.BOOLEAN)(False, False, False)


# ---- do not disturb

def has_quiet():
    return quiet() is not None


def quiet():
    try:
        return create(*QUIET).text(3) != LOUD
    except OSError:
        return None


def toggle_quiet():
    try:
        now = create(*QUIET)
        now.do(4, SILENT if now.text(3) == LOUD else LOUD)
        return now.text(3) != LOUD
    except OSError:
        return None


# ---- pictures of the screen

def screenshot(folder):
    """Windows' own: drag over a part of the screen."""
    os.startfile("ms-screenclip:")
    return True


def _known(folder):
    path = ctypes.c_void_p()
    if function("shell32", "SHGetKnownFolderPath", w.LONG, ctypes.c_void_p, w.DWORD, w.HANDLE, ctypes.c_void_p)(byref(folder), 0, None, byref(path)):
        return None
    try:
        return ctypes.wstring_at(path.value)
    finally:
        function("ole32", "CoTaskMemFree", None, ctypes.c_void_p)(path)


def screenshots(chosen=None):
    """The folder pictures of the screen go to: Windows' own if there is one yet, or the one in config.json."""
    for place in (_known(SCREENSHOTS), chosen, _known(PICTURES)):
        if place and Path(place).expanduser().is_dir():
            return Path(place).expanduser()
    return Path.home()


# ---- videos of the screen

def can_record():
    """Windows lets a program take pictures of a whole screen since version 1903."""
    return sys.getwindowsversion().build >= 18362


def recording():
    """(whether it hears you, file) of the recorder that runs, or None. It writes this down itself."""
    try:
        return tuple(RUNS.read_text(encoding="utf-8").split("\n", 1)) if jobs.is_running(JOB) else None
    except OSError:
        return None


def start_recording(folder, microphone, screen=None):
    """What the phone should show."""
    folder = Path(folder).expanduser()
    folder.mkdir(parents=True, exist_ok=True)
    STATE.mkdir(parents=True, exist_ok=True)
    file = folder / time.strftime("Recording %Y-%m-%d at %H.%M.%S.mp4")
    with open(STATE / "recorder.log", "w", encoding="utf-8") as log:
        process = subprocess.Popen([sys.executable, "-m", "dekko_helper.windows.recorder", str(file), str(int(microphone))], stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                   creationflags=0x08000000)      # no window
    for _ in range(100):
        now = recording()
        if now:
            return {"on": True, "since": int(time.time() * 1000), "microphone": now[0] == "1"}
        if process.poll():      # not 0, as when a second tap came too soon
            break
        time.sleep(.1)
    if process.poll() is None:
        process.kill()
    return {"on": False, "error": True}


def stop_recording(hears_you, file):
    events.tell(STOP)      # it closes the file, then ends
    for _ in range(200):
        if not jobs.is_running(JOB):
            break
        time.sleep(.1)
    return {"on": False, "saved": True} if os.path.isfile(file) and os.path.getsize(file) else {"on": False, "error": True}
