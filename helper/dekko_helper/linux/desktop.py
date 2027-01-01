"""Windows: which there are, which is in front, showing and closing one.

There is no common way on Linux, so each window manager has its own few lines: Hyprland, Sway and i3, niri, KDE, GNOME. Where an
X server keeps the windows it is asked instead, and that is one way for Cinnamon, MATE, Xfce and many more. On any other desktop
Dekko opens apps, but does not know which run (`find` returns None).
"""
import json
import os
import socket
import struct
import time
from collections import namedtuple

from .apps import CHROMIUM
from .bus import BUS, INTERFACE, MEMBER, SENDER, Bus
from .programs import RUNTIME, is_desktop
from .x11 import Display

# `order` counts from the window used last (0) back to the one not used for longest. `front`: it has the keyboard now.
# `process`: the number of the program it belongs to, 0 where that is not told
Window = namedtuple("Window", "id kind title order front process", defaults=(0,))


def _kind(name, kind):
    """X11 has two names for a window where Wayland has one. When a Chromium browser shows a website as an app, the first is the
    website and the second the browser: here they are put together as the browser itself does it on Wayland."""
    if name.startswith("crx_"):
        return name
    if "__" in name or name.lower() != kind.lower() and " " not in name and any(browser in kind.lower() for browser in CHROMIUM):
        return f"{kind}-{name}{'' if '__' in name else '__'}-Default"
    return kind or name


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
        self.display = None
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
        found, old = [], {}

        def walk(node):
            inside = {item["id"]: item for item in node.get("nodes", []) + node.get("floating_nodes", [])}
            for id in dict.fromkeys([*node.get("focus", []), *inside]):
                if id in inside:
                    walk(inside[id])
            if not inside and (node.get("pid") or node.get("window")):
                names = node.get("window_properties") or {}
                if not node.get("pid"):
                    old[node["id"]] = node["window"]
                kind = node.get("app_id") or _kind(names.get("instance") or "", names.get("class") or "")
                found.append(Window(node["id"], kind, node.get("name") or "", len(found), bool(node.get("focused")), node.get("pid") or 0))
        walk(self.ask(4))
        processes = self._processes(old) if old else {}
        return [window._replace(process=processes.get(window.id, window.process)) for window in found]

    def _processes(self, windows):
        """i3 does not say which program a window belongs to. The X server does."""
        try:
            self.display = self.display or Display()
            return {id: item["_NET_WM_PID"][0] for id, item in zip(windows, self.display.properties(windows.values(), ["_NET_WM_PID"])) if item["_NET_WM_PID"]}
        except OSError:
            self.display = None
            return {}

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


class KWin:
    """KDE. It answers no questions about windows, but runs small scripts inside itself, and those see and do everything."""
    PLACE = ("org.kde.KWin", "/Scripting", "org.kde.kwin.Scripting")
    # Plasma 6 and, behind the ??, Plasma 5. stackingOrder has the window on top last, which is the one used last
    TELL = """const tell = (what, answered) => {
  const front = workspace.activeWindow ?? workspace.activeClient, all = [...(workspace.stackingOrder ?? workspace.clientList())].filter((one) => (one.normalWindow || one.dialog) && !one.skipTaskbar && !one.deleted);
  const windows = all.map((one) => ({ id: String(one.internalId), kind: String(one.resourceClass || one.desktopFileName || ''), title: String(one.caption), process: one.pid, front: one === front, small: one.minimized }));
  callDBus(TO, '/dekko', 'in.aroice.Dekko', what, JSON.stringify({ windows, screen: (workspace.activeScreen || {}).name || null }), answered ?? (() => {}));
};
"""
    # it stays, says when a window came, went or got the keyboard, and is quiet for good once nobody answers any more
    STAY = """let unanswered = 0;
const changes = ['windowAdded', 'windowRemoved', 'windowActivated', 'clientAdded', 'clientRemoved', 'clientActivated'].map((name) => workspace[name]).filter(Boolean);
const changed = () => {
  if (unanswered++ > 5) return changes.forEach((change) => change.disconnect(changed));
  tell('changed', () => { unanswered = 0; });
};
changes.forEach((change) => change.connect(changed));
"""
    DO = """const one = (workspace.stackingOrder ?? workspace.clientList()).find((one) => String(one.internalId) === ID);
if (one) WHAT;
"""

    def __init__(self):
        self.bus, self.ear, self.seen = Bus(), None, None
        try:
            self.kwin = self.bus.call(BUS, "/org/freedesktop/DBus", BUS, "GetNameOwner", self.PLACE[0])[0]
        except OSError:
            self.bus.close()
            raise

    def _run(self, bus, name, code, stays=False):
        """KWin reads a script from a file, so that is where it goes until it has run."""
        file = RUNTIME / f"{name}.js"
        file.write_text(code, encoding="utf-8")
        bus.call(*self.PLACE, "unloadScript", name)
        bus.call(*self.PLACE, "loadScript", str(file), name)
        bus.call(*self.PLACE, "start")
        said = bus.hear("ready", self.kwin)[0]
        file.unlink(missing_ok=True)
        if not stays:
            bus.call(*self.PLACE, "unloadScript", name)
        return json.loads(said)

    def _ask(self, more=""):
        return self._run(self.bus, f"dekko-{os.getpid()}", f"const TO = {json.dumps(self.bus.name)};\n{self.TELL}{more}tell('ready');\n")

    @staticmethod
    def _windows(seen):
        """From the one used last. What was made small lies behind everything else, wherever it was before."""
        found = sorted(reversed(seen["windows"]), key=lambda item: (not item["front"], bool(item["small"])))
        return [Window(item["id"], item["kind"], item["title"], order, item["front"], item["process"]) for order, item in enumerate(found)]

    def windows(self):
        return self._windows(self.seen or self._ask())      # to whoever listens it has been told already

    def show(self, window):
        key = "workspace.activeWindow === undefined ? workspace.activeClient = one : workspace.activeWindow = one"
        self._ask(self.DO.replace("ID", json.dumps(window.id)).replace("WHAT", key))

    def close(self, window):
        self._ask(self.DO.replace("ID", json.dumps(window.id)).replace("WHAT", "one.closeWindow()"))

    def is_locked(self):
        return None

    def is_dark(self):
        return False

    def screen(self):
        return self._ask()["screen"]

    def listen(self):
        self.ear = Bus()
        self.seen = self._run(self.ear, "dekko-watcher", f"const TO = {json.dumps(self.ear.name)};\n{self.TELL}{self.STAY}tell('ready');\n", stays=True)
        return self.ear.link

    def is_change(self, data):
        said = [message.values for message in self.ear.take(data) if message.fields.get(MEMBER) == "changed" and message.fields.get(SENDER) == self.kwin]
        if said:
            self.seen = json.loads(said[-1][0])
        return bool(said)


class Gnome:
    """GNOME. It answers no other program about windows. Its extension Window Calls does, and many programs use that one:
    https://extensions.gnome.org/extension/4724/window-calls/"""
    SHELL = "org.gnome.Shell"
    PLACE = (SHELL, "/org/gnome/Shell/Extensions/Windows", "org.gnome.Shell.Extensions.Windows")
    LOCK = ("org.gnome.ScreenSaver", "/org/gnome/ScreenSaver", "org.gnome.ScreenSaver")
    CHANGES = {"org.gnome.Shell.Introspect": "/org/gnome/Shell/Introspect", LOCK[2]: LOCK[1]}      # GNOME announces these to everybody
    KINDS = (0, 3, 4)      # a window, and two sorts of dialog; not the desktop, a panel or a menu

    def __init__(self):
        self.bus, self.ear, self.seen = Bus(), None, []
        try:
            self.windows()
        except (OSError, ValueError):
            self.bus.close()
            raise

    def windows(self):
        """The list has the window on top last, which is the one used last."""
        found = self._list()
        if found is None:
            return self.seen
        found = [item for item in reversed(found) if item.get("window_type") in self.KINDS]
        found.sort(key=lambda item: (not item.get("focus"), self._is_small(item)))
        self.seen = [Window(item["id"], item.get("wm_class") or "", item.get("title") or "", order, bool(item.get("focus")), item.get("pid") or 0)
                     for order, item in enumerate(found)]
        return self.seen

    def _list(self):
        """None while the screen is locked: GNOME puts extensions away for that long, and does so a moment before it says that it
        is locked. Whoever listens waits for that moment."""
        for left in range(4, -1, -1):
            try:
                return json.loads(self.bus.call(*self.PLACE, "List")[0])
            except OSError:
                if not self.ear or not left:
                    raise
            if self.is_locked():
                return None
            time.sleep(.2)

    def _is_small(self, item):
        """It keeps its place in the list, but is not what was used before. Only a tap asks for that, the dots need no order."""
        if self.ear or item.get("focus"):
            return False
        try:
            return bool(json.loads(self.bus.call(*self.PLACE, "Details", item["id"])[0]).get("minimized"))
        except (OSError, ValueError):
            return False      # it has just been closed

    def show(self, window):
        self.leave_overview(self.bus)
        self.bus.call(*self.PLACE, "Activate", window.id)

    @classmethod
    def leave_overview(cls, bus):
        """This comes first: when it goes it gives the keyboard back to whoever had it."""
        bus.call(cls.SHELL, "/org/gnome/Shell", "org.freedesktop.DBus.Properties", "Set", cls.SHELL, "OverviewActive", False)

    def close(self, window):
        self.bus.call(*self.PLACE, "Close", window.id)

    def is_locked(self):
        try:
            return self.bus.call(*self.LOCK, "GetActive")[0]
        except OSError:
            return None

    def is_dark(self):
        return False

    def screen(self):
        return None

    def listen(self):
        self.ear = Bus()
        for interface, path in self.CHANGES.items():
            self.ear.announce(interface, path)
        return self.ear.link

    def is_change(self, data):
        return any(message.fields.get(INTERFACE) in self.CHANGES and message.fields[MEMBER].endswith("Changed") for message in self.ear.take(data))


class X11:
    """Any desktop whose windows an X server keeps: Cinnamon, MATE, Xfce, LXQt, Openbox, and GNOME as it was. Their window managers
    write down there what is open, and do what a panel asks for."""
    ALL, LIST, FRONT, SMALL = "_NET_CLIENT_LIST", "_NET_CLIENT_LIST_STACKING", "_NET_ACTIVE_WINDOW", "_NET_WM_STATE_HIDDEN"
    KINDS = ("_NET_WM_WINDOW_TYPE_NORMAL", "_NET_WM_WINDOW_TYPE_DIALOG")      # not the desktop, a panel or a menu
    PARTS = ("WM_CLASS", "_NET_WM_NAME", "WM_NAME", "_NET_WM_STATE", "_NET_WM_WINDOW_TYPE", "_NET_WM_PID")
    ANNOUNCED = 28

    def __init__(self):
        self.display, self.ear = Display(), None
        known, = self.display.properties([self.display.root], ["_NET_SUPPORTED"])
        if self.display.atom(self.LIST)[0] not in known["_NET_SUPPORTED"]:      # at login the server is there first
            self.display.close()
            raise OSError("no window manager yet")
        self.power = self.display.extension("DPMS")

    def windows(self):
        """The list has the window on top last, which is the one used last. Xfce leaves its first window out of it until there is a
        second one, so what is only in the other list counts as well."""
        lists, = self.display.properties([self.display.root], [self.ALL, self.LIST, self.FRONT])
        ids, front, found = list(dict.fromkeys([*lists[self.LIST][::-1], *lists[self.ALL]])), [*lists[self.FRONT], 0][0], []
        small, *kinds = self.display.atom(self.SMALL, *self.KINDS)
        for id, item in zip(ids, self.display.properties(ids, self.PARTS)):
            if item["WM_CLASS"] and (not item["_NET_WM_WINDOW_TYPE"] or set(item["_NET_WM_WINDOW_TYPE"]) & set(kinds)):
                name, kind, *_ = f"{item['WM_CLASS']}\0\0".split("\0")
                title, process = item["_NET_WM_NAME"] or item["WM_NAME"] or "", [*item["_NET_WM_PID"], 0][0]
                found.append((id != front, small in item["_NET_WM_STATE"], len(found), Window(id, _kind(name, kind), title, 0, id == front, process)))
        return [window._replace(order=order) for order, (*_, window) in enumerate(sorted(found))]

    def show(self, window):
        if is_desktop("GNOME"):
            try:
                bus = Bus()
                Gnome.leave_overview(bus)
                bus.close()
            except OSError:
                pass      # it has none
        self.display.request(window.id, self.FRONT, 2, self.display.time())      # 2: a person asks for it, not a program

    def close(self, window):
        self.display.request(window.id, "_NET_CLOSE_WINDOW", self.display.time(), 2)

    def is_locked(self):
        """xscreensaver writes it down there, a newer one also that it asks for the password now. Of any other this says nothing."""
        status, = self.display.properties([self.display.root], ["_SCREENSAVER_STATUS"])
        return True if set(status["_SCREENSAVER_STATUS"][:1]) & set(self.display.atom("LOCK", "AUTH")) else None

    def is_dark(self):
        """Whether the screens are off."""
        if not self.power:
            return False
        answer, = self.display.ask((self.power[0], 7))
        return bool(answer and answer[10] and struct.unpack_from("=H", answer, 8)[0])

    def screen(self):
        return None

    def listen(self):
        self.ear = Display()
        self.ear.listen_to(self.ear.root)
        return self.ear.link

    def is_change(self, data):
        names = self.display.atom(self.ALL, self.LIST, self.FRONT)
        return any(event[0] & 127 == self.ANNOUNCED and struct.unpack_from("=I", event, 8)[0] in names for event in self.ear.take(data))


def find():
    """The window manager that runs now, or None when it is one Dekko cannot talk to."""
    for kind in (Hyprland, Sway, Niri, KWin, Gnome, X11):
        try:
            return kind()
        except (OSError, ValueError):
            continue
    return None


def newest(mine):
    return min(mine, key=lambda window: window.order)


def toggle(desktop, windows, mine):
    """Shows the newest of `mine`. When it is in front already the one used before it comes back, as a second tap should."""
    if not any(window.front for window in mine):
        return desktop.show(newest(mine))
    before = sorted((window for window in windows if window not in mine), key=lambda window: window.order)
    if before:
        desktop.show(before[0])
