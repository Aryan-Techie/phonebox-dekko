"""Starting programs, and asking them."""
import os
import re
import shlex
import shutil
import subprocess
from pathlib import Path

RUNTIME = Path(os.environ.get("XDG_RUNTIME_DIR") or f"/run/user/{os.getuid()}")


def get_ready(newer=False):
    """Whoever starts this may know little about the desktop: PhoneBox and the watcher can run before it does. What is
    missing in the environment is asked from systemd, where desktops leave it. What systemd itself started takes all of it
    from there (`newer`): it may have been started in the session before, which had other keys."""
    os.environ["XDG_RUNTIME_DIR"] = str(RUNTIME)
    os.environ.setdefault("DBUS_SESSION_BUS_ADDRESS", f"unix:path={RUNTIME}/bus")
    for line in (output(["systemctl", "--user", "show-environment"]) or "").splitlines():
        name, _, value = line.partition("=")
        if name == "PATH":
            there = os.environ.get("PATH", "").split(":")
            os.environ["PATH"] = ":".join([*there, *(folder for folder in value.split(":") if folder not in there)])
        elif value and not value.startswith("$'") and (newer or name not in os.environ):
            os.environ[name] = value


def is_desktop(*names):
    """Whether this is one of these. Some have several names, such as ubuntu:GNOME."""
    return bool(set(names) & set(os.environ.get("XDG_CURRENT_DESKTOP", "").split(":")))


def output(words, seconds=5):
    """What a program prints, or None when it is missing, fails or hangs."""
    try:
        done = subprocess.run(words, capture_output=True, text=True, timeout=seconds, env={**os.environ, "LC_ALL": "C.UTF-8"})
    except (OSError, subprocess.TimeoutExpired, UnicodeDecodeError):
        return None
    return done.stdout if done.returncode == 0 else None


def first(*choices):
    """The first of several commands whose program is on this computer."""
    return next((words for words in choices if words and shutil.which(words[0])), None)


def launch(words, name="app", folder=None):
    """Starts a program in a unit of its own. As a child of PhoneBox it would end whenever PhoneBox does."""
    if shutil.which("systemd-run"):
        unit = f"app-dekko-{re.sub('[^A-Za-z0-9]+', '_', name)}-{os.getpid()}.scope"
        words = ["systemd-run", "--user", "--scope", "--quiet", "--collect", "--slice=app.slice", f"--unit={unit}", "--", *words]
    folder = folder if folder and Path(folder).is_dir() else Path.home()
    return subprocess.Popen(words, cwd=folder, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


def leave_overview(bus=None):
    """GNOME shows all windows small after every login, and what opens then is one more of them. So that goes first: it also
    gives the keyboard back to whoever had it. `bus` comes from who knows already that this is GNOME."""
    if bus or is_desktop("GNOME"):
        from .bus import Bus      # which needs this file itself
        try:
            (bus or Bus()).call("org.gnome.Shell", "/org/gnome/Shell", "org.freedesktop.DBus.Properties", "Set", "org.gnome.Shell", "OverviewActive", False)
        except OSError:
            pass      # it has none


def show(what, name):
    """An address, a file or a folder, in whatever usually opens it."""
    leave_overview()
    launch(["xdg-open", str(what)], name)


def show_task(address):
    """A task's page, or the note it is in."""
    show(address, "tasks")


def split(command):
    try:
        return shlex.split(command)
    except ValueError:
        return command.split()
