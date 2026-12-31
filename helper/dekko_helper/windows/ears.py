"""What tells the watcher that something changed: a tap, another window in front, and Windows' own notes about microphones,
cameras and sound outputs. In between it sleeps. What says nothing by itself is asked every two seconds: that takes a
thousandth of a second."""
import ctypes
import time
import winreg
from ctypes import byref
from ctypes import wintypes as w

from . import desktop, events, notices
from .api import function, guid
from .live import CONSENT

TAP, COVER, WALLPAPER = "tap", "cover", "wallpaper"
OUTPUTS = r"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render"
DISPLAY = guid("6fe69556-704a-47a0-8f24-c28d936fda47")      # a power setting: 0 while the screens are off
HOOK = ctypes.WINFUNCTYPE(None, w.HANDLE, w.DWORD, w.HWND, w.LONG, w.LONG, w.DWORD, w.DWORD)
POWER = ctypes.WINFUNCTYPE(w.ULONG, ctypes.c_void_p, w.ULONG, ctypes.c_void_p)

_wait = function("user32", "MsgWaitForMultipleObjectsEx", w.DWORD, w.DWORD, ctypes.c_void_p, w.DWORD, w.DWORD, w.DWORD)
_next = function("user32", "PeekMessageW", w.BOOL, ctypes.c_void_p, w.HWND, w.UINT, w.UINT, w.UINT)
_translate = function("user32", "TranslateMessage", w.BOOL, ctypes.c_void_p)
_dispatch = function("user32", "DispatchMessageW", ctypes.c_ssize_t, ctypes.c_void_p)
_touched = function("user32", "GetLastInputInfo", w.BOOL, ctypes.c_void_p)
_clock = function("kernel32", "GetTickCount", w.DWORD)
_needed = function("powrprof", "CallNtPowerInformation", w.LONG, ctypes.c_int, ctypes.c_void_p, w.ULONG, ctypes.c_void_p, w.ULONG)
_notify = function("advapi32", "RegNotifyChangeKeyValue", w.LONG, ctypes.c_void_p, w.BOOL, w.DWORD, w.HANDLE, w.BOOL)


def tell_watcher(what=b"tap"):
    """Called by a command that may have changed something the watcher shows."""
    events.tell({b"cover": COVER, b"wallpaper": WALLPAPER}.get(what, TAP))


class LAST(ctypes.Structure):
    _fields_ = [("size", w.UINT), ("time", w.DWORD)]


class SUBSCRIBER(ctypes.Structure):
    _fields_ = [("callback", POWER), ("context", ctypes.c_void_p)]


class Notes:
    """A place in the registry, and an event for when something in it changes."""

    def __init__(self, root, place):
        self.key, self.event = winreg.OpenKey(root, place, 0, winreg.KEY_NOTIFY), events.Event(stays=False)
        self.again()

    def again(self):
        """It is good for one change."""
        _notify(int(self.key), True, 1 | 4, self.event.handle, True)


class Ears:
    def __init__(self, watcher):
        self.watcher, self.desktop, self.heard, self.screens, self.needed_at, self.notices = watcher, desktop.find(), [], 1, -1e9, None

    def open(self):
        for name, what in ((TAP, b"tap"), (COVER, b"cover"), (WALLPAPER, b"wallpaper")):
            self.heard.append((events.Event(name, stays=False).handle, lambda what=what: self.watcher.hear(what)))
        for root, place, job, seconds in ((winreg.HKEY_CURRENT_USER, CONSENT + r"\microphone", "live", .3), (winreg.HKEY_CURRENT_USER, CONSENT + r"\webcam", "live", .3),
                                          (winreg.HKEY_LOCAL_MACHINE, OUTPUTS, "outputs", .4)):
            try:
                notes = Notes(root, place)
            except OSError:      # nothing has ever asked for a camera here
                continue
            self.heard.append((notes.event.handle, lambda notes=notes, job=job, seconds=seconds: (notes.again(), self.watcher.soon(job, seconds))))
        # Python has to keep what Windows calls back, or it would throw it away
        self.on_front = HOOK(lambda *_: (self.watcher.soon("windows", .15), self.watcher.soon("windows again", 1)))
        function("user32", "SetWinEventHook", w.HANDLE, w.DWORD, w.DWORD, w.HMODULE, HOOK, w.DWORD, w.DWORD, w.DWORD)(3, 3, None, self.on_front, 0, 0, 0)
        self.on_power, handle = SUBSCRIBER(POWER(self._screens_changed)), w.HANDLE()
        function("powrprof", "PowerSettingRegisterNotification", w.DWORD, ctypes.c_void_p, w.DWORD, ctypes.c_void_p, ctypes.c_void_p)(byref(DISPLAY), 2, byref(self.on_power), byref(handle))
        self.watcher.find_apps()
        return ""

    def _screens_changed(self, _, kind, setting):
        if kind == 0x8013:      # the setting's name, the length of its value, its value
            self.screens = w.DWORD.from_address(setting + 20).value
        return 0

    def wait(self, seconds):
        handles = (w.HANDLE * len(self.heard))(*(handle for handle, _ in self.heard))
        which = _wait(len(handles), handles, max(0, int(seconds * 1000 + .999)), 0x4FF, 4)
        if which < len(handles):
            self.heard[which][1]()
        message = w.MSG()
        while _next(byref(message), None, 0, 0, 1):      # among them: another window came to the front
            _translate(byref(message))
            _dispatch(byref(message))

    def quiet(self):
        """{name of a wait: whether nobody has touched anything for that long}. A film keeps the screens on, and when it ends
        the time starts anew."""
        last, state = LAST(ctypes.sizeof(LAST)), w.ULONG()
        _touched(byref(last))
        if _needed(16, None, 0, byref(state), 4) == 0 and state.value & 2:
            self.needed_at = time.monotonic()
        idle = min((_clock() - last.time & 0xFFFFFFFF) / 1000, time.monotonic() - self.needed_at)
        return {name: idle >= seconds for name, seconds in self.watcher.waits.items()}

    def is_dark(self):
        return self.screens == 0

    def look_closely(self):
        self.watcher.send_windows()
        self.watcher.send_outputs()
        if self.watcher.notices:
            try:
                self.notices = self.notices or notices.Listener()
                for notice in self.notices.read():
                    self.watcher.pass_on(*notice)
            except OSError:
                self.notices = None      # it asks anew in two seconds

    # what only other systems need
    def look(self):
        pass

    def listen_to_sound(self):
        pass

    def lose_desktop(self):
        pass
