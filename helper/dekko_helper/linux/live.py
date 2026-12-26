"""Is a microphone or camera in use? The sound server knows who records, and the kernel who holds a camera open: nothing
is recorded for this."""
import json
import os
from pathlib import Path

from ..common import STATE
from .programs import output

MUTED = STATE / "muted-microphones.json"      # the microphones Dekko muted
METERS = ("pavucontrol", "pwvucontrol", "cava", "easyeffects")      # they measure, nobody listens
CAMERAS = Path("/sys/module/uvcvideo/refcnt")      # how often a USB camera is open; most built-in ones count as USB


def _list(what):
    try:
        return json.loads(output(["pactl", "-f", "json", "list", what]) or "[]")
    except ValueError:
        return []


def _microphones():
    """{index: source}, without the ones that only repeat what a loudspeaker plays."""
    return {source["index"]: source for source in _list("sources")
            if not source.get("monitor_source") and (source.get("properties") or {}).get("device.class") != "monitor"}


def _listeners(ignored):
    """(names of the apps that record, the microphones they use)"""
    streams = [stream for stream in _list("source-outputs") if not stream.get("corked")]
    known = _microphones() if streams else {}
    names, used = set(), {}
    for stream in streams:
        values = stream.get("properties") or {}
        name = values.get("application.name") or values.get("application.process.binary") or "An app"
        binary = values.get("application.process.binary") or ""
        hidden = any(word in f"{name} {binary}".casefold() for word in (*METERS, *(part.casefold() for part in ignored)))
        if stream.get("source") in known and not hidden:
            names.add(name)
            used[stream["source"]] = known[stream["source"]]
    return sorted(names), list(used.values())


def camera_runs(processes=Path("/proc"), count=CAMERAS, devices=Path("/dev")):
    try:
        if int(count.read_text()) == 0:
            return False      # the short way: with no camera open there is nobody to look for
    except (OSError, ValueError):
        if not any(devices.glob("video*")):
            return False      # there is no camera at all
    for process in processes.glob("[0-9]*"):
        try:
            for file in os.scandir(process / "fd"):
                if os.readlink(file.path).startswith("/dev/video"):
                    return True
        except OSError:
            continue      # someone else's process, or it has just ended
    return False


def microphone(ignored):
    names, used = _listeners(ignored)
    return {"microphone": names, "muted": bool(used) and all(source.get("mute") for source in used), "canMute": bool(used)}


# ---- mute: for every app at once

def _mute(names, on):
    """Returns those that are there to be told."""
    told = {source["name"] for source in _list("sources")} & set(names) if names else set()
    for name in sorted(told):
        output(["pactl", "set-source-mute", name, "1" if on else "0"])
    return told


def muted():
    try:
        return json.loads(MUTED.read_text())
    except (OSError, ValueError):
        return []


def toggle_mute(ignored):
    """What is muted is written down, so that the watcher can give it back when the last app stops recording: the next
    call never starts muted."""
    used = _listeners(ignored)[1]
    loud = [source["name"] for source in used if not source.get("mute")]
    if not loud:
        return unmute([source["name"] for source in used])
    MUTED.parent.mkdir(parents=True, exist_ok=True)
    MUTED.write_text(json.dumps(sorted({*muted(), *loud})))
    _mute(loud, True)


def unmute(more=()):
    """One that was unplugged in the meantime stays on the list: it is still muted when it comes back."""
    ours = set(muted())
    left = ours - _mute(ours | set(more), False)
    MUTED.write_text(json.dumps(sorted(left))) if left else MUTED.unlink(missing_ok=True)
