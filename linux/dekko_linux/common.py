"""PhoneBox, the checked config, and starting programs."""
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HOME = Path(os.environ.get("DEKKO_HOME") or "~/.local/share/dekko").expanduser()
RUNTIME = Path(os.environ.get("XDG_RUNTIME_DIR") or f"/run/user/{os.getuid()}")
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # PhoneBox is on this computer: never through a proxy


def log(text):
    print(time.strftime("%Y-%m-%dT%H:%M:%S"), text, file=sys.stderr, flush=True)


def fail(text):
    sys.exit(f"dekko-linux: {text}")


def number(text):
    """A small number that always stands for the same text (dekko_tasks.py and the Mac helper have the same function)."""
    value = 5381
    for byte in text.encode():
        value = (value * 33 & 0xFFFFFFFF) ^ byte
    return value % 900000 + 1


def join_session():
    """Whoever starts this may know little about the desktop: PhoneBox and the watcher can run before it does. What is
    missing in the environment is asked from systemd, where desktops leave it."""
    os.environ["XDG_RUNTIME_DIR"] = str(RUNTIME)
    os.environ.setdefault("DBUS_SESSION_BUS_ADDRESS", f"unix:path={RUNTIME}/bus")
    for line in (output(["systemctl", "--user", "show-environment"]) or "").splitlines():
        name, _, value = line.partition("=")
        if name == "PATH":
            there = os.environ.get("PATH", "").split(":")
            os.environ["PATH"] = ":".join([*there, *(folder for folder in value.split(":") if folder not in there)])
        elif value and not value.startswith("$'"):
            os.environ.setdefault(name, value)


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


def split(command):
    try:
        return shlex.split(command)
    except ValueError:
        return command.split()


class Config:
    """The copy the installer checked and filled in."""

    def __init__(self):
        try:
            self.all = json.loads((HOME / "config.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            fail("there is no config yet. Run ./dekko install")
        self.items = self.all["shortcuts"]["grid"] + self.all["shortcuts"]["dock"]

    def __getitem__(self, part):
        return self.all[part]


class Agent:
    """PhoneBox's local API."""

    def __init__(self, address):
        self.address = address.rstrip("/")

    def request(self, path, method="GET", body=None):
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        request = urllib.request.Request(f"{self.address}/api/{path}", data=data, method=method, headers={"Content-Type": "application/json"} if data else {})
        try:
            with DIRECT.open(request, timeout=5) as answer:
                return answer.read()
        except OSError:      # also what urllib raises for an error status
            return None

    def json(self, path):
        try:
            return json.loads(self.request(path) or b"null")
        except ValueError:
            return None

    def push(self, key, value):
        return self.request("push/dekko-" + key, "POST", value) is not None
