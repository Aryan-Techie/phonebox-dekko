"""The buttons on the controls page. Every desktop has its own programs for these, so each is the first one found."""
import os
import shlex
import signal
import time
from pathlib import Path

from ..common import STATE
from . import processes
from .bus import BUS, Bus
from .programs import first, is_desktop, launch, output

DESKTOPS_WITH_A_LOCK = {"GNOME", "KDE", "XFCE", "X-Cinnamon", "Cinnamon", "MATE", "Budgie", "COSMIC", "Pantheon", "Unity", "LXQt"}
SAVERS = ("org.cinnamon.ScreenSaver", "org.mate.ScreenSaver", "org.xfce.ScreenSaver")
LOCK_OF = (      # what these have in their own menu: on Xfce and LXQt people choose what it starts, and not each listens to logind
    (("X-Cinnamon", "Cinnamon"), ["cinnamon-screensaver-command", "--lock"]), (("MATE",), ["mate-screensaver-command", "--lock"]),
    (("XFCE",), ["xflock4"]), (("LXQt",), ["lxqt-leave", "--lockscreen"]),
)
LOCKERS = ("hyprlock", "swaylock", "gtklock", "waylock", "i3lock")
RECORDING = STATE / "recording"      # the recorder's process id and the file it writes


# ---- lock, sleep, screen saver

def _session():
    return (output(["loginctl", "show-user", str(os.getuid()), "-p", "Display", "--value"]) or "").strip()


_known = {"session": "", "bus": None}      # for is_locked: they stay the same as long as somebody is signed in


def lock():
    words = first(["omarchy-system-lock"])
    if not words and not is_desktop(*DESKTOPS_WITH_A_LOCK):
        words = first(["hyprlock"], ["swaylock", "-f"], ["gtklock", "-d"], ["waylock", "-fork-on-lock"], ["i3lock"])
    if not words:
        words = ["loginctl", "lock-session", *filter(None, [_session()])]
        own = first(*(command for desktops, command in LOCK_OF if is_desktop(*desktops)))
        if own:
            words = ["sh", "-c", f"{shlex.join(own)} || {shlex.join(words)}"]
    launch(words, "lock")


def _saver():
    """What the screen saver of Cinnamon, MATE or Xfce says: logind hears nothing of their locks. None where none of them runs."""
    try:
        bus = _known["bus"] = _known["bus"] or Bus()
        for name in SAVERS:
            if bus.call(BUS, "/org/freedesktop/DBus", BUS, "NameHasOwner", name)[0]:      # asking it itself would start one
                return bool(bus.call(name, "/" + name.replace(".", "/"), name, "GetActive")[0])
    except OSError:
        if _known["bus"]:
            _known["bus"].close()
        _known["bus"] = None
    return None


def is_locked(desktop):
    """Asked every two seconds, so those come first that answer without a program being started."""
    known = desktop.is_locked() if desktop else None
    if known is None:
        known = _saver()
    if known is not None:
        return known
    _known["session"] = _known["session"] or _session()
    hint = (output(["loginctl", "show-session", _known["session"] or "self", "-p", "LockedHint", "--value"]) or "").strip()
    if not hint:
        _known["session"] = ""      # that one is over
    return hint == "yes" or is_running(*LOCKERS)


def is_running(*names):
    return bool(processes.running(*names))


def screen_saver():
    words = first(["omarchy-launch-screensaver", "force"], ["xscreensaver-command", "-activate"])
    launch(words, "screen-saver") if words else lock()


def sleep():
    launch(["systemctl", "suspend"], "sleep")


# ---- do not disturb

NOTIFICATIONS = "org.freedesktop.Notifications"
PLASMA_ASK = (NOTIFICATIONS, "/org/freedesktop/Notifications", "org.freedesktop.DBus.Properties", "Get", NOTIFICATIONS, "Inhibited")
PLASMA_SWITCH = ("org.kde.kglobalaccel", "/component/plasmashell", "org.kde.kglobalaccel.Component", "invokeShortcut", "toggle do not disturb")
SETTINGS = (      # of which desktops, the setting, and its value while notifications are silent
    (("GNOME", "Budgie", "Unity"), ("org.gnome.desktop.notifications", "show-banners"), "false"),
    (("X-Cinnamon", "Cinnamon"), ("org.cinnamon.desktop.notifications", "display-notifications"), "false"),
    (("MATE",), ("org.mate.NotificationDaemon", "do-not-disturb"), "true"),
)
OTHER = {"true": "false", "false": "true"}


def _plasma(call):
    """KDE has no program for this. What the desktop itself answers, or None."""
    try:
        bus = Bus()
        try:
            return bus.call(*call)
        finally:
            bus.close()
    except OSError:
        return None


def _quiet_ways():
    """How to ask, what the answer is when it is on, and how to switch."""
    ways = [
        (["omarchy-shell", "notifications", "isDnd"], lambda text: {"on": True, "off": False}.get(text), ["omarchy-shell", "notifications", "toggleDnd"]),
        (["swaync-client", "--get-dnd", "--skip-wait"], lambda text: text == "true", ["swaync-client", "--toggle-dnd", "--skip-wait"]),
        (["dunstctl", "is-paused"], lambda text: text == "true", ["dunstctl", "set-paused", "toggle"]),
        (["makoctl", "mode"], lambda text: "do-not-disturb" in text.split(), ["makoctl", "mode", "-t", "do-not-disturb"]),
    ]
    for desktops, setting, silent in SETTINGS:
        if is_desktop(*desktops):
            ways.append((["gsettings", "get", *setting], lambda text: text == silent, lambda on: ["gsettings", "set", *setting, OTHER[silent] if on else silent]))
            break
    if is_desktop("XFCE"):      # asked for this one alone it fails until somebody has switched it once
        ask = ["xfconf-query", "-c", "xfce4-notifyd"]
        ways.append(([*ask, "-lv"], lambda text: ["/do-not-disturb", "true"] in map(str.split, text.splitlines()),
                     lambda on: [*ask, "-p", "/do-not-disturb", "-n", "-t", "bool", "-s", "false" if on else "true"]))
    return [way for way in ways if first(way[0])]


def has_quiet():
    return is_desktop("KDE") or bool(_quiet_ways())


def _quiet():
    """(whether notifications are silent, what changes it), or None when nothing answers."""
    if is_desktop("KDE"):
        said = _plasma(PLASMA_ASK)
        return said and (said[0], lambda: _plasma(PLASMA_SWITCH))
    for ask, is_on, switch in _quiet_ways():
        text = output(ask, 2)
        on = is_on(text.strip()) if text is not None else None
        if on is not None:
            return on, lambda: output(switch(on) if callable(switch) else switch)
    return None


def quiet():
    now = _quiet()
    return now[0] if now else None


def toggle_quiet():
    now = _quiet()
    if now:
        now[1]()
    return quiet()


# ---- pictures and videos of the screen

def screenshot(folder):
    grim = ["sh", "-c", 'file="$0/$(date +Screenshot-%Y-%m-%d-%H%M%S.png)"; area=$(slurp) && grim -g "$area" "$file" && { command -v wl-copy && wl-copy < "$file"; }', str(screenshots(folder))]
    words = first(["omarchy-capture-screenshot"], ["hyprshot", "-m", "region", "-o", str(screenshots(folder))], ["spectacle", "-r"], ["gnome-screenshot", "-a"], ["mate-screenshot", "-a"], ["xfce4-screenshooter", "-r"],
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
