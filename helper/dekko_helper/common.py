"""PhoneBox, the checked config, and a few small things every part needs."""
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

if sys.platform == "win32":
    HOME = Path(os.environ.get("DEKKO_HOME") or Path(os.environ["LOCALAPPDATA"]) / "Dekko" / "data")
else:
    HOME = Path(os.environ.get("DEKKO_HOME") or "~/.local/share/dekko").expanduser()
STATE = HOME / "state"
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # PhoneBox is on this computer: never through a proxy


def log(text):
    print(time.strftime("%Y-%m-%dT%H:%M:%S"), text, file=sys.stderr, flush=True)


def fail(text):
    sys.exit(f"dekko: {text}")


def number(text):
    """A small number that always stands for the same text (dekko_tasks.py and the Mac helper have the same function)."""
    value = 5381
    for byte in text.encode():
        value = (value * 33 & 0xFFFFFFFF) ^ byte
    return value % 900000 + 1


def is_ours(info):
    """Whether PhoneBox runs for the user this runs for. There is one port for the whole computer: with two people signed in,
    the PhoneBox that answers may be the other's, and so may the phone. (dekko_tasks.py has the same function.)"""
    for place in (Path(info["configPath"]), Path(info["configPath"]).parent) if info and info.get("configPath") else ():
        try:
            return place.stat().st_uid == os.getuid() if sys.platform != "win32" else bool(place.stat())
        except FileNotFoundError:
            continue
        except OSError:      # in a home folder that is closed to us
            return False
    return True


def private(path, flags):
    """For open(): a file only the user can read."""
    return os.open(path, flags, 0o600)


def fetch(request, timeout):
    """Something from the internet."""
    if sys.platform == "win32":
        from .windows import trust
        return trust.fetch(request, timeout)
    return urllib.request.urlopen(request, timeout=timeout)


def swap(new, path):
    """Puts a file in the place of another. Windows refuses while somebody reads that one, which is soon over."""
    for wait in (.01, .02, .05, .1, .2, .5, 0):
        try:
            return new.replace(path)
        except PermissionError:
            if sys.platform != "win32" or not wait:
                raise
            time.sleep(wait)


class Config:
    """The copy the installer checked and filled in."""

    def __init__(self):
        try:
            self.all = json.loads((HOME / "config.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            fail("there is no config yet. Run dekko install")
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
