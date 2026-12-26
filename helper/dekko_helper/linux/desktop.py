"""Windows: which there are, which is in front, showing and closing one.

There is no common way on Linux, so each window manager has its own few lines: Hyprland, Sway and i3, niri. On any other
desktop Dekko opens apps, but does not know which run (`find` returns None).
"""
import json
import os
import socket
import struct
from collections import namedtuple

from .programs import RUNTIME

# `order` counts from the window used last (0) back to the one not used for longest. `front`: it has the keyboard now.
# `process`: the number of the program it belongs to, 0 where that is not told
Window = namedtuple("Window", "id kind title order front process", defaults=(0,))


def _connect(path):
    link = socket.socket(socket.AF_UNIX)
    link.settimeout(3)
    try:
        link.connect(str(path))
    except OSError:
        link.close()
        raise
    return link


def _read_all(link):
    parts = []
    while True:
        part = link.recv(65536)
        if not part:
            return b"".join(parts)
        parts.append(part)


class Hyprland:
    CHANGES = (b"openwindow>>", b"closewindow>>", b"activewindowv2>>")

    def __init__(self):
        """The newest instance that answers: the name in the environment may be of a session that has ended."""
        found = sorted((RUNTIME / "hypr").glob("*/.socket.sock"), key=lambda path: path.stat().st_mtime, reverse=True)
        for path in found:
            self.folder = path.parent
            try:
                self.ask("j/version")
            except OSError:
                continue
            os.environ["HYPRLAND_INSTANCE_SIGNATURE"] = self.folder.name
            return
        raise OSError("no Hyprland")

    def ask(self, text):
        with _connect(self.folder / ".socket.sock") as link:
            link.sendall(text.encode())
            return _read_all(link).decode(errors="replace")

    def windows(self):
        front = json.loads(self.ask("j/activewindow")).get("address")
        return [Window(item["address"], item.get("class") or item.get("initialClass") or "", item.get("title") or "", item["focusHistoryID"], item["address"] == front, item.get("pid", 0))
                for item in json.loads(self.ask("j/clients")) if item.get("mapped", True) and item["focusHistoryID"] >= 0]

    def _do(self, lua, classic):
        """Since 0.55 a config in Lua changes how a command is written, so the answer decides which it takes."""
        if self.ask("dispatch " + lua).startswith(("Invalid", "error")):
            self.ask("dispatch " + classic)

    def show(self, window):
        self._do(f'hl.dsp.focus({{ window = "address:{window.id}" }})', f"focuswindow address:{window.id}")

    def close(self, window):
        self._do(f'hl.dsp.window.close({{ window = "address:{window.id}" }})', f"closewindow address:{window.id}")

    def is_locked(self):
        try:
            return bool(json.loads(self.ask("j/locked"))["locked"])
        except (ValueError, KeyError, TypeError):      # an older one does not know
            return None

    def is_dark(self):
        """Whether all screens are off."""
        screens = json.loads(self.ask("j/monitors"))
        return bool(screens) and not any(screen.get("dpmsStatus", True) for screen in screens)

    def screen(self):
        """The name of the screen in use."""
        return next((screen["name"] for screen in json.loads(self.ask("j/monitors")) if screen.get("focused")), None)

    def listen(self):
        return _connect(self.folder / ".socket2.sock")

    def is_change(self, data):
        return any(name in data for name in self.CHANGES)


class Sway:
    """Sway, and i3, which speaks the same."""

    def __init__(self):
        self.path = os.environ.get("SWAYSOCK") or os.environ.get("I3SOCK") or ""
        if not os.path.exists(self.path):
            found = sorted(RUNTIME.glob("sway-ipc.*.sock"), key=lambda path: path.stat().st_mtime) or sorted(RUNTIME.glob("i3/ipc-socket.*"))
            if not found:
                raise OSError("no Sway")
            self.path = str(found[-1])
        self.ask(7)

    @staticmethod
    def _message(kind, text=""):
        return b"i3-ipc" + struct.pack("=II", len(text.encode()), kind) + text.encode()

    def ask(self, kind, text=""):
        with _connect(self.path) as link:
            link.sendall(self._message(kind, text))
            data = b""
            while len(data) < 14 or len(data) < 14 + struct.unpack("=I", data[6:10])[0]:
                part = link.recv(65536)
                if not part:
                    raise OSError("Sway hung up")
                data += part
            return json.loads(data[14:])

    def windows(self):
        """`focus` lists what is inside a container, the last used first. Read that way, the tree gives the order."""
        found = []

        def walk(node):
            inside = {item["id"]: item for item in node.get("nodes", []) + node.get("floating_nodes", [])}
            for id in dict.fromkeys([*node.get("focus", []), *inside]):
                if id in inside:
                    walk(inside[id])
            if not inside and (node.get("pid") or node.get("window")):
                found.append(Window(node["id"], node.get("app_id") or (node.get("window_properties") or {}).get("class") or "", node.get("name") or "", len(found), bool(node.get("focused")), node.get("pid") or 0))
        walk(self.ask(4))
        return found

    def show(self, window):
        self.ask(0, f"[con_id={window.id}] focus")

    def close(self, window):
        self.ask(0, f"[con_id={window.id}] kill")

    def is_locked(self):
        return None

    def is_dark(self):
        screens = [screen for screen in self.ask(3) if screen.get("active")]
        return bool(screens) and not any(screen.get("power", screen.get("dpms", True)) for screen in screens)

    def screen(self):
        return next((screen["name"] for screen in self.ask(3) if screen.get("focused")), None)

    def listen(self):
        link = _connect(self.path)
        link.sendall(self._message(2, '["window"]'))
        return link

    def is_change(self, data):
        return True


class Niri:
    def __init__(self):
        self.path = os.environ.get("NIRI_SOCKET") or ""
        if not os.path.exists(self.path):
            found = sorted(RUNTIME.glob("niri.*.sock"), key=lambda path: path.stat().st_mtime)
            if not found:
                raise OSError("no niri")
            self.path = str(found[-1])
        self.ask("Version")

    def ask(self, what):
        with _connect(self.path) as link:
            link.sendall(json.dumps(what).encode() + b"\n")
            data = b""
            while not data.endswith(b"\n"):
                part = link.recv(65536)
                if not part:
                    break
                data += part
        answer = json.loads(data)
        if "Ok" not in answer:
            raise OSError(f"niri: {answer.get('Err')}")
        return next(iter(answer["Ok"].values())) if isinstance(answer["Ok"], dict) else None

    def windows(self):
        def used(item):
            when = item.get("focus_timestamp") or {}
            return (not item.get("is_focused"), -when.get("secs", 0), -when.get("nanos", 0))
        return [Window(item["id"], item.get("app_id") or "", item.get("title") or "", order, bool(item.get("is_focused")), item.get("pid") or 0) for order, item in enumerate(sorted(self.ask("Windows"), key=used))]

    def show(self, window):
        self.ask({"Action": {"FocusWindow": {"id": window.id}}})

    def close(self, window):
        self.ask({"Action": {"CloseWindow": {"id": window.id}}})

    def is_locked(self):
        return None

    def is_dark(self):
        return False

    def screen(self):
        return (self.ask("FocusedOutput") or {}).get("name")

    def listen(self):
        link = _connect(self.path)
        link.sendall(b'"EventStream"\n')
        return link

    def is_change(self, data):
        return b"Window" in data


def find():
    """The window manager that runs now, or None when it is one Dekko cannot talk to."""
    for kind in (Hyprland, Sway, Niri):
        try:
            return kind()
        except (OSError, ValueError):
            continue
    return None


def toggle(desktop, windows, mine):
    """Shows the newest of `mine`. When it is in front already the one used before it comes back, as a second tap should."""
    mine = sorted(mine, key=lambda window: window.order)
    if not any(window.front for window in mine):
        return desktop.show(mine[0])
    before = sorted((window for window in windows if window not in mine), key=lambda window: window.order)
    if before:
        desktop.show(before[0])
