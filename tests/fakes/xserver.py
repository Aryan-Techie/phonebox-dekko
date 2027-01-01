"""An X11 desktop as far as Dekko speaks with one: a few windows, a window manager that does what a panel asks for, and a
clock that says how long nobody has touched anything."""
import socket
import struct
import threading

ROOT, SYNC, SERVERTIME, IDLETIME, FIRST_EVENT = 77, 134, 4, 9, 83


def filled(data):
    return data + b"\0" * (-len(data) % 4)


class FakeX:
    def __init__(self, folder, cookie=None, extensions=("SYNC", "DPMS"), manager=True):
        self.path, self.cookie, self.extensions, self.manager = folder / "x", cookie, extensions, manager
        self.windows = []      # [number, (name, class), title], the one on top first, as the other stand-ins have them
        self.small, self.types, self.process, self.asked, self.atoms = set(), {}, 4321, [], ["", *(f"old-{i}" for i in range(68))]
        self.forgotten = set()      # Xfce leaves its first window out of the one list until there is a second one
        self.links, self.listeners, self.alarms, self.idle, self.dark, self.saver = [], [], {}, 0, False, None
        self.server = socket.socket(socket.AF_UNIX)
        self.server.bind(str(self.path))
        self.server.listen()
        threading.Thread(target=self.serve, daemon=True).start()

    def env(self):
        return {"DISPLAY": str(self.path), "XAUTHORITY": str(self.path.parent / "cookies"), "WAYLAND_DISPLAY": "", "XDG_SESSION_TYPE": "x11"}

    def write_cookies(self, *cookies):
        parts = lambda cookie: (b"desk", b"", b"MIT-MAGIC-COOKIE-1", cookie)      # noqa: E731
        (self.path.parent / "cookies").write_bytes(b"".join(b"\1\0" + b"".join(struct.pack(">H", len(part)) + part for part in parts(cookie)) for cookie in cookies))

    def close(self):
        for link in [self.server, *self.links]:
            link.close()

    def serve(self):
        while True:
            try:
                link = self.server.accept()[0]
            except OSError:
                return
            self.links.append(link)
            threading.Thread(target=self.talk, args=(link,), daemon=True).start()

    def talk(self, link):
        stream, number = link.makefile("rb"), 0
        try:
            _, _, _, name, cookie = struct.unpack("=BxHHHHxx", stream.read(12))
            stream.read(len(filled(b" " * name)))
            if self.cookie and stream.read(len(filled(b" " * cookie)))[:cookie] != self.cookie:
                return link.sendall(struct.pack("=BBHHH", 0, 2, 11, 0, 1) + b"no  ")
            body = struct.pack("=IIIIHHBB10x", 1, 0x400000, 0x1FFFFF, 0, 5, 65535, 1, 2) + filled(b"Dekko") + b" " * 16 + struct.pack("=I", ROOT) + b" " * 36
            link.sendall(struct.pack("=BxHHH", 1, 11, 0, len(body) // 4) + body)
            while True:
                code, detail, size = struct.unpack("=BBH", stream.read(4))
                number += 1
                answer = self.hear(link, code, detail, stream.read(4 * size - 4))
                if answer == "error":
                    link.sendall(struct.pack("=BBH28x", 0, 3, number & 0xFFFF))
                elif answer is not None:
                    middle, more = answer if isinstance(answer, tuple) else (answer, b"")
                    link.sendall(struct.pack("=BBHI", 1, middle[0], number & 0xFFFF, len(filled(more)) // 4) + middle[1:].ljust(24, b"\0") + filled(more))
        except (OSError, struct.error, ValueError):
            pass      # closed

    # ---- requests

    def hear(self, link, code, detail, body):
        """An answer is the byte after its kind and the next 24, and whatever is longer."""
        if code == 16:      # InternAtom
            name = body[4:4 + struct.unpack_from("=H", body)[0]].decode()
            return b"\0" + struct.pack("=I", self.number(name))
        if code == 20:      # GetProperty
            return self.property(*struct.unpack_from("=II", body))
        if code == 98:      # QueryExtension
            name = body[4:4 + struct.unpack_from("=H", body)[0]].decode()
            return b"\0" + bytes([name in self.extensions, {"SYNC": SYNC, "DPMS": 140}.get(name, 150), FIRST_EVENT, 0])
        if code == 2 and struct.unpack("=III", body) == (ROOT, 0x800, 0x400000):
            self.listeners.append(link)
        if code == 25:      # SendEvent
            self.do(*struct.unpack_from("=IIBBHIIII", body))
        if code == 140 and detail == 7:
            return b"\0" + struct.pack("=HB", 3 if self.dark else 0, 1)
        if code == SYNC:
            return self.sync(link, detail, body)
        return None

    def number(self, name):
        if name not in self.atoms:
            self.atoms.append(name)
        return self.atoms.index(name)

    def property(self, window, atom):
        name = self.atoms[atom]
        if window == ROOT:
            numbers = {"_NET_CLIENT_LIST": sorted(item[0] for item in self.windows), "_NET_CLIENT_LIST_STACKING": [item[0] for item in reversed(self.windows) if item[0] not in self.forgotten], "_NET_ACTIVE_WINDOW": [self.windows[0][0] if self.windows and self.windows[0][0] not in self.small else 0],
                       "_NET_SUPPORTED": [self.number("_NET_ACTIVE_WINDOW"), self.number("_NET_CLIENT_LIST_STACKING")],
                       "_SCREENSAVER_STATUS": self.saver and [self.number(self.saver), 1798774197, 0]}.get(name if self.manager else "")
            return self.value(numbers=numbers)
        item = next((item for item in self.windows if item[0] == window), None)
        if not item:
            return "error"      # it has just been closed
        return {"WM_CLASS": lambda: self.value("\0".join([*item[1], ""])), "_NET_WM_NAME": lambda: self.value(item[2]), "_NET_WM_PID": lambda: self.value(numbers=[self.process]),
                "_NET_WM_STATE": lambda: self.value(numbers=[self.number("_NET_WM_STATE_HIDDEN")] if window in self.small else []),
                "_NET_WM_WINDOW_TYPE": lambda: self.value(numbers=[self.number(self.types[window])] if window in self.types else None)}.get(name, self.value)()

    @staticmethod
    def value(text=None, numbers=None):
        if text is None and numbers is None:
            return b"\0"
        data = text.encode() if numbers is None else struct.pack(f"={len(numbers)}I", *numbers)
        return bytes([32 if numbers is not None else 8]) + struct.pack("=III", 1, 0, len(data) if numbers is None else len(numbers)), data

    def do(self, to, mask, kind, size, _, window, atom, *values):
        assert (to, mask, kind & 127, size) == (ROOT, 0x180000, 33, 32), "as a window manager wants it"
        name, item = self.atoms[atom], next(item for item in self.windows if item[0] == window)
        assert values["_NET_ACTIVE_WINDOW" == name] == (123456 if "SYNC" in self.extensions else 0), "window managers want to know when"
        self.windows.remove(item)
        if name == "_NET_ACTIVE_WINDOW":
            assert values[0] == 2, "asked for by the person, not by a program"
            self.windows.insert(0, item)
            self.small.discard(window)
        self.asked.append(f"{name} {window}")
        self.changed()

    # ---- what it tells by itself

    def changed(self, name="_NET_CLIENT_LIST_STACKING"):
        for link in self.listeners:
            link.sendall(struct.pack("=BxHIIIB15x", 28, 0, ROOT, self.number(name), 0, 0))

    def sync(self, link, what, body):
        if what == 0:
            return b"\0" + bytes([3, 1])
        if what == 1:
            names = [(SERVERTIME, b"SERVERTIME"), (IDLETIME, b"IDLETIME"), (11, b"DEVICEIDLETIME 2")]
            entry = lambda number, name: struct.pack("=IiIH", number, 0, 4, len(name)) + name + b"\0" * (-(len(name) + 2) % 4)      # noqa: E731
            return b"\0" + struct.pack("=I", len(names)), b"".join(entry(*item) for item in names)
        if what == 5:
            return b"\0" + struct.pack("=iI", *{IDLETIME: (0, self.idle), SERVERTIME: (7, 123456)}[struct.unpack("=I", body)[0]])
        if what == 8:
            id, mask, counter, kind, high, low, test, step, more, events = struct.unpack("=IIIIiIIiII", body)
            assert (mask, counter, kind, high, step, more, events) == (0x3F, IDLETIME, 0, 0, 0, 0, 1)
            self.alarms[id] = [link, low, test, True]
        if what == 9:      # some servers forget an alarm that has gone off until it is changed
            id, mask, events = struct.unpack("=III", body)
            assert (mask, events) == (0x20, 1)
            self.alarms[id][3] = True
        return None

    def touched(self, seconds):
        """Nobody has touched anything for so long."""
        before, self.idle = self.idle, seconds * 1000
        for id, alarm in self.alarms.items():
            link, wait, test, ready = alarm
            if ready and (before < wait <= self.idle if test == 0 else before > wait >= self.idle):
                alarm[3] = False
                link.sendall(struct.pack("=BBHIiIiIIB3x", FIRST_EVENT + 1, 1, 0, id, 0, self.idle, 0, wait, 0, 0))
