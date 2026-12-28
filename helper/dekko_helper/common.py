"""PhoneBox, the checked config, and a few small things every part needs.

Every tap starts this anew, so what asks the internet or PhoneBox is loaded where it is needed: that alone takes Python longer
than all the rest."""
import json
import os
import sys
import threading
import time
from pathlib import Path

if sys.platform == "win32":
    HOME = Path(os.environ.get("DEKKO_HOME") or Path(os.environ["LOCALAPPDATA"]) / "Dekko" / "data")
else:
    HOME = Path(os.environ.get("DEKKO_HOME") or "~/.local/share/dekko").expanduser()
STATE = HOME / "state"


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
    import urllib.request
    return urllib.request.urlopen(request, timeout=timeout)


def whole(answer, seconds, most=32_000_000):
    """All of an answer. A timeout alone starts anew with every byte, so one that drips would hold this up for ever, and one
    without an end would fill the memory. (dekko_tasks.py has the same function.)"""
    parts, size, end = [], 0, time.monotonic() + seconds
    while part := answer.read1(1 << 16):
        parts.append(part)
        size += len(part)
        if size > most or time.monotonic() > end:
            raise OSError("this answer has no end")
    if getattr(answer, "length", None):
        raise OSError("this answer was cut off")
    return b"".join(parts)


def keep_small(log, most=5_000_000, every=10):
    """A command that runs for weeks would fill the disk with what it says. Beyond `most` bytes only the last fifth stays: the end says why it failed."""
    def look():
        while True:
            time.sleep(every)
            try:
                size = os.fstat(log.fileno()).st_size
                if size > most:
                    with open(log.name, "rb") as said:
                        said.seek(size - most // 5)
                        end = said.read()
                    os.lseek(log.fileno(), 0, os.SEEK_SET)      # the command shares this place in the file, and goes on writing behind the end
                    os.write(log.fileno(), end[end.find(b"\n") + 1:])
                    os.truncate(log.fileno(), os.lseek(log.fileno(), 0, os.SEEK_CUR))
            except (OSError, ValueError):      # closed: the command has ended
                return
    threading.Thread(target=look, daemon=True).start()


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
        self.items = [item for page in (self.all["shortcuts"], *self.all["shortcuts"].get("more", [])) for part in ("grid", "dock") for item in page[part] or []]

    def __getitem__(self, part):
        return self.all[part]


class Agent:
    """PhoneBox's local API."""

    def __init__(self, address):
        self.address = address.rstrip("/")

    def request(self, path, method="GET", body=None):
        from http.client import HTTPConnection, HTTPException
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        try:
            line = HTTPConnection(self.address.partition("://")[2], timeout=5)      # knows of no proxy: PhoneBox is on this computer
            try:
                line.request(method, f"/api/{path}", data, {"Connection": "close", **({"Content-Type": "application/json"} if data else {})})
                answer = line.getresponse()
                return whole(answer, 5) if answer.status < 300 else None
            finally:
                line.close()
        except (OSError, HTTPException):
            return None

    def json(self, path):
        try:
            return json.loads(self.request(path) or b"null")
        except ValueError:
            return None

    def push(self, key, value):
        return self.request("push/dekko-" + key, "POST", value) is not None
