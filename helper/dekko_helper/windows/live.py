"""Is a microphone or camera in use? Windows knows which app records and writes down who has the camera: nothing is recorded
for this."""
import ctypes
import json
import sys
import winreg
from ctypes import byref, c_void_p
from ctypes import wintypes as w

from ..common import STATE
from .api import function, guid, program
from .recorder import NAME
from .sound import IN, devices

MUTED = STATE / "muted-microphones.json"      # the microphones Dekko muted
SESSIONS, SESSION = guid("77aa99a0-1bd6-484f-8bc7-2c654c9a9b6f"), "bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"
CONSENT = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore"


# ---- who

def _app_name(process):
    path, id = program(process)
    if path.lower() == sys.executable.lower():
        return NAME
    if id:
        from .apps import name_of
        name = name_of(id)
        if name:
            return name
    return describe(path) or path.rsplit("\\", 1)[-1].removesuffix(".exe") or "An app"


def describe(path):
    """What a program calls itself: "Google Chrome" for chrome.exe."""
    size = function("version", "GetFileVersionInfoSizeW", w.DWORD, w.LPCWSTR, c_void_p)(path, None) if path else 0
    if not size:
        return ""
    data, place, length = ctypes.create_string_buffer(size), c_void_p(), w.UINT()
    ask = function("version", "VerQueryValueW", w.BOOL, c_void_p, w.LPCWSTR, c_void_p, c_void_p)
    if not function("version", "GetFileVersionInfoW", w.BOOL, w.LPCWSTR, w.DWORD, w.DWORD, c_void_p)(path, 0, size, data):
        return ""
    if not ask(data, r"\VarFileInfo\Translation", byref(place), byref(length)) or length.value < 4:
        return ""
    language, letters = (w.WORD * 2).from_address(place.value)
    if not ask(data, rf"\StringFileInfo\{language:04x}{letters:04x}\FileDescription", byref(place), byref(length)) or not length.value:
        return ""
    return ctypes.wstring_at(place.value, length.value).rstrip("\0 ")


def _recorders(device):
    """The processes that listen to this microphone right now."""
    found = device.com.object(3, byref(SESSIONS), w.DWORD(23), None).object(5)
    for i in range(found.get(3, ctypes.c_int)):
        session = found.object(4, ctypes.c_int(i))
        if session.get(3, ctypes.c_int) == 1:
            yield session.other(SESSION).get(14, w.DWORD)


def _listeners(ignored):
    """(names of the apps that record, the microphones they use)"""
    names, used = set(), []
    for device in devices(IN):
        try:
            here = {_app_name(process) for process in _recorders(device)}
        except OSError:      # it was just unplugged
            continue
        here = {name for name in here if not any(part.casefold() in name.casefold() for part in ignored)}
        names |= here
        used += [device] if here else []
    return sorted(names), used


def _is_muted(device):
    return bool(device.volume().get(15, w.BOOL))


def microphone(ignored):
    names, used = _listeners(ignored)
    return {"microphone": names, "muted": bool(used) and all(map(_is_muted, used)), "canMute": bool(used)}


# ---- the camera

def _children(place):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, place) as folder:
            return [winreg.EnumKey(folder, i) for i in range(winreg.QueryInfoKey(folder)[0])]
    except OSError:
        return []


def _is_open(place):
    """Windows writes down when an app took the camera and when it gave it back; 0 is not yet."""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, place) as entry:
            return winreg.QueryValueEx(entry, "LastUsedTimeStart")[0] > 0 and winreg.QueryValueEx(entry, "LastUsedTimeStop")[0] == 0
    except OSError:
        return False


def _running():
    """The paths of all programs that run, in small letters, and the families of apps from the Store."""
    ids, size = (w.DWORD * 8192)(), w.DWORD()
    function("kernel32", "K32EnumProcesses", w.BOOL, c_void_p, w.DWORD, c_void_p)(ids, ctypes.sizeof(ids), byref(size))
    found = [program(id) for id in ids[:size.value // 4]]
    return {path.lower() for path, _ in found} | {id.split("!")[0].lower() for _, id in found if id}


def camera_runs():
    """An app that crashed never gave the camera back, so it has to be running as well."""
    place = CONSENT + r"\webcam"
    using = [name for name in _children(place) if name != "NonPackaged" and _is_open(rf"{place}\{name}")]
    using += [name.replace("#", "\\") for name in _children(place + r"\NonPackaged") if _is_open(rf"{place}\NonPackaged\{name}")]
    return bool(using) and bool({name.lower() for name in using} & _running())


# ---- mute: for every app at once

def _mute(ids, on):
    """Returns those that are there to be told."""
    told = set()
    for device in devices(IN) if ids else []:
        if device.id in ids:
            try:
                device.volume().do(14, w.BOOL(on), None)
                told.add(device.id)
            except OSError:      # it was just unplugged
                continue
    return told


def muted():
    try:
        return json.loads(MUTED.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def toggle_mute(ignored):
    """What is muted is written down, so that the watcher can give it back when the last app stops recording: the next
    call never starts muted."""
    used = _listeners(ignored)[1]
    loud = [device.id for device in used if not _is_muted(device)]
    if not loud:
        return unmute([device.id for device in used])
    MUTED.parent.mkdir(parents=True, exist_ok=True)
    MUTED.write_text(json.dumps(sorted({*muted(), *loud})), encoding="utf-8")
    _mute(loud, True)


def unmute(more=()):
    """One that was unplugged in the meantime stays on the list: it is still muted when it comes back."""
    ours = set(muted())
    left = ours - _mute(ours | set(more), False)
    MUTED.write_text(json.dumps(sorted(left)), encoding="utf-8") if left else MUTED.unlink(missing_ok=True)
