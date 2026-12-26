"""The buttons on the controls page. Every desktop has its own programs for these, so each is the first one found."""
import os
import signal
import time
from pathlib import Path

from ..common import STATE
from .programs import first, launch, output

DESKTOPS_WITH_A_LOCK = {"GNOME", "KDE", "XFCE", "X-Cinnamon", "Cinnamon", "MATE", "Budgie", "COSMIC", "Pantheon", "Unity", "LXQt"}
LOCKERS = ("hyprlock", "swaylock", "gtklock", "waylock", "i3lock")
RECORDING = STATE / "recording"      # the recorder's process id and the file it writes


def _is(*names):
    return bool(set(names) & set(os.environ.get("XDG_CURRENT_DESKTOP", "").split(":")))


# ---- lock, sleep, screen saver

def _session():
    return (output(["loginctl", "show-user", str(os.getuid()), "-p", "Display", "--value"]) or "").strip()


_known = {"session": ""}      # for is_locked: it stays the same as long as somebody is signed in


def lock():
    words = first(["omarchy-system-lock"])
    if not words and not _is(*DESKTOPS_WITH_A_LOCK):
        words = first(["hyprlock"], ["swaylock", "-f"], ["gtklock", "-d"], ["waylock", "-fork-on-lock"], ["i3lock"])
    launch(words or ["loginctl", "lock-session", *filter(None, [_session()])], "lock")


def is_locked(desktop):
    """Asked every two seconds, so the window manager comes first: it answers without starting a program."""
    known = desktop.is_locked() if desktop else None
    if known is not None:
        return known
    _known["session"] = _known["session"] or _session()
    hint = (output(["loginctl", "show-session", _known["session"] or "self", "-p", "LockedHint", "--value"]) or "").strip()
    if not hint:
        _known["session"] = ""      # that one is over
    return hint == "yes" or is_running(*LOCKERS)


def is_running(*names):
    for place in Path("/proc").glob("[0-9]*/comm"):
        try:
            if place.read_text().strip() in names and place.stat().st_uid == os.getuid():
                return True
        except OSError:
            continue
    return False


def screen_saver():
    words = first(["omarchy-launch-screensaver", "force"], ["xscreensaver-command", "-activate"])
    launch(words, "screen-saver") if words else lock()


def sleep():
    launch(["systemctl", "suspend"], "sleep")


# ---- do not disturb: how to ask, what the answer is when it is on, and how to switch

def _quiet_ways():
    ways = [
        (["omarchy-shell", "notifications", "isDnd"], lambda text: {"on": True, "off": False}.get(text), ["omarchy-shell", "notifications", "toggleDnd"]),
        (["swaync-client", "--get-dnd", "--skip-wait"], lambda text: text == "true", ["swaync-client", "--toggle-dnd", "--skip-wait"]),
        (["dunstctl", "is-paused"], lambda text: text == "true", ["dunstctl", "set-paused", "toggle"]),
        (["makoctl", "mode"], lambda text: "do-not-disturb" in text.split(), ["makoctl", "mode", "-t", "do-not-disturb"]),
    ]
    if _is("GNOME", "Budgie", "Unity"):
        banners = ["org.gnome.desktop.notifications", "show-banners"]
        ways.append((["gsettings", "get", *banners], lambda text: text == "false", lambda on: ["gsettings", "set", *banners, "true" if on else "false"]))
    return [way for way in ways if first(way[0])]


def has_quiet():
    return bool(_quiet_ways())


def _quiet():
    """(whether notifications are silent, the command that changes it), or None when nothing answers."""
    for ask, is_on, switch in _quiet_ways():
        text = output(ask, 2)
        on = is_on(text.strip()) if text is not None else None
        if on is not None:
            return on, switch(on) if callable(switch) else switch
    return None


def quiet():
    now = _quiet()
    return now[0] if now else None


def toggle_quiet():
    now = _quiet()
    if now:
        output(now[1])
    return quiet()


# ---- pictures and videos of the screen

def screenshot(folder):
    grim = ["sh", "-c", 'file="$0/$(date +Screenshot-%Y-%m-%d-%H%M%S.png)"; area=$(slurp) && grim -g "$area" "$file" && { command -v wl-copy && wl-copy < "$file"; }', str(screenshots(folder))]
    words = first(["omarchy-capture-screenshot"], ["hyprshot", "-m", "region", "-o", str(screenshots(folder))], ["spectacle", "-r"], ["gnome-screenshot", "-a"], ["xfce4-screenshooter", "-r"],
                  ["flameshot", "gui"], ["slurp"], ["maim", "-s", str(screenshots(folder) / time.strftime("Screenshot-%Y-%m-%d-%H%M%S.png"))])
    if words == ["slurp"]:
        words = grim if first(["grim"]) else None
    if words:
        launch(words, "screenshot")
    return bool(words)


def screenshots(chosen=None):
    """The folder pictures of the screen go to: the one in config.json unless the desktop has its own idea."""
    for place in (os.environ.get("OMARCHY_SCREENSHOT_DIR"), os.environ.get("XDG_SCREENSHOTS_DIR"), chosen, "~/Pictures/Screenshots", "~/Pictures"):
        if place and Path(place).expanduser().is_dir():
            return Path(place).expanduser()
    return Path.home()


def has_recorder():
    return bool(first(["gpu-screen-recorder"], ["wf-recorder"]))


def recorder(file, microphone, screen):
    """The command that records. `screen` is the name of the one in use, where it is known."""
    if first(["gpu-screen-recorder"]):
        return ["gpu-screen-recorder", "-w", screen or "screen", "-f", "60", "-a", "default_output|default_input" if microphone else "default_output", "-o", file]
    # this one takes a single source, and left alone it is the microphone. With several screens and none named it asks which
    sink = (output(["pactl", "get-default-sink"]) or "").strip()
    sound = ["-a"] if microphone else [f"--audio={sink}.monitor"] if sink else []
    return ["wf-recorder", *(["-o", screen] if screen else []), *sound, "-f", file]


def recording():
    """(process id, file) of the recorder that runs, or None."""
    try:
        id, file = RECORDING.read_text().split("\n", 1)
        with open(f"/proc/{int(id)}/cmdline", "rb") as text:
            return (int(id), file) if file.encode() in text.read() else None
    except (OSError, ValueError):
        return None


def start_recording(folder, microphone, screen=None):
    """What the phone should show."""
    folder = Path(folder).expanduser()
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / time.strftime("Recording %Y-%m-%d at %H.%M.%S.mp4")
    process = launch(recorder(str(file), microphone, screen), "recorder")
    RECORDING.parent.mkdir(parents=True, exist_ok=True)
    RECORDING.write_text(f"{process.pid}\n{file}")
    time.sleep(1)      # one that may not record ends at once
    if process.poll() is not None:
        return {"on": False, "error": True}
    return {"on": True, "since": int(time.time() * 1000), "microphone": microphone}


def stop_recording(id, file):
    os.kill(id, signal.SIGINT)      # it closes the file, then ends
    for _ in range(100):
        if not recording():
            break
        time.sleep(.1)
    RECORDING.unlink(missing_ok=True)
    return {"on": False, "saved": True} if os.path.isfile(file) else {"on": False, "error": True}
