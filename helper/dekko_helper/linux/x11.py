"""Just enough X11 to ask the server what is open, and to be told of changes. Nothing has to be installed for it."""
import os
import re
import socket
import struct
import sys
from pathlib import Path

WAIT, ANSWER, GENERIC = 3, 1, 35
INTERN_ATOM, GET_PROPERTY, SEND_EVENT, SET_WINDOW, HAS_EXTENSION = 16, 20, 25, 2, 98


def _place(display):
    """(the socket, the number of the display). One on another computer is none of ours."""
    if display.startswith(("/", "unix:/")):
        return display[display.index("/"):], ""
    found = re.fullmatch(r"(?:unix)?:(\d+)(?:\.\d+)?", display)
    if not found:
        raise OSError("no X11 on this computer")
    return f"/tmp/.X11-unix/X{found[1]}", found[1]


def _cookies(number):
    """What the server wants to hear before it lets anybody in, from the file it was written to at login."""
    try:
        data = Path(os.environ.get("XAUTHORITY") or "~/.Xauthority").expanduser().read_bytes()
    except OSError:
        return []
    found, at = [], 0
    while at + 2 < len(data):
        at, parts = at + 2, []      # a number for the kind of address, then the address, the display, the name of the way, the cookie
        for _ in range(4):
            size = int.from_bytes(data[at:at + 2], "big")
            parts.append(data[at + 2:at + 2 + size])
            at += 2 + size
        if parts[2] == b"MIT-MAGIC-COOKIE-1" and parts[1].decode(errors="replace") in ("", number):
            found.append(parts[3])
    return list(dict.fromkeys(found))


def _filled(data):
    return data + b"\0" * (-len(data) % 4)


class Display:
    """The X server of a desktop that runs on X11. An OSError on Wayland: the server there knows of old programs only."""

    def __init__(self):
        if os.environ.get("WAYLAND_DISPLAY") and os.environ.get("XDG_SESSION_TYPE") != "x11":
            raise OSError("this is Wayland")
        path, number = _place(os.environ.get("DISPLAY") or "")
        for cookie in [*_cookies(number), None]:
            self.link, self.data, self.sent, self.atoms, self.events = socket.socket(socket.AF_UNIX), b"", 0, {}, []
            self.sync, self.clocks = None, None
            self.link.settimeout(WAIT)
            try:
                self.link.connect(path)
                said = self._greet(cookie)
                if said:
                    break
            except OSError:
                self.close()
                raise
            self.close()
        else:
            raise PermissionError("X11 lets nobody in")
        self.numbers, vendor, formats = struct.unpack_from("=I", said, 4)[0], struct.unpack_from("=H", said, 16)[0], said[21]
        self.root, = struct.unpack_from("=I", said, 32 + len(_filled(b" " * vendor)) + 8 * formats)
        if self.extension("XWAYLAND"):
            self.close()
            raise OSError("this is Wayland")

    def close(self):
        self.link.close()

    def _greet(self, cookie):
        way = b"MIT-MAGIC-COOKIE-1" if cookie else b""
        self.link.sendall(struct.pack("=BxHHHHxx", ord("l" if sys.byteorder == "little" else "B"), 11, 0, len(way), len(cookie or b"")) + _filled(way) + _filled(cookie or b""))
        head = self._read(8)
        said = self._read(4 * struct.unpack_from("=H", head, 6)[0])
        return said if head[0] == 1 else None

    def _more(self):
        part = self.link.recv(65536)
        if not part:
            raise ConnectionError("X11 closed the connection")
        self.data += part

    def _read(self, size):
        while len(self.data) < size:
            self._more()
        part, self.data = self.data[:size], self.data[size:]
        return part

    def _next(self):
        """The next message that is there already, or None: an answer, an error, or something that happened."""
        size = 32 + (4 * struct.unpack_from("=I", self.data, 4)[0] if len(self.data) >= 32 and self.data[0] in (ANSWER, GENERIC) else 0)
        return self._read(size) if len(self.data) >= size else None

    # ---- to be told

    def take(self, data):
        """For whoever reads from `link` themself: what has happened, 32 bytes each."""
        self.data += data
        while True:
            message = self._next()
            if not message:
                break
            if message[0] > ANSWER:
                self.events.append(message)
        events, self.events = self.events, []
        return events

    # ---- to ask

    def tell(self, code, detail=0, body=b""):
        """A request without an answer. Its number, by which an answer names it."""
        self.link.sendall(struct.pack("=BBH", code, detail, 1 + len(_filled(body)) // 4) + _filled(body))
        self.sent += 1
        return self.sent & 0xFFFF

    def ask(self, *requests):
        """All of them at once. The answer to each, None where there was an error: a window may just have been closed."""
        waits = [self.tell(*request) for request in requests]
        answers = dict.fromkeys(waits)
        while waits:
            message = self._next()
            if not message:
                self._more()
            elif message[0] > ANSWER:
                self.events.append(message)
            else:
                number, = struct.unpack_from("=H", message, 2)
                if number in answers:
                    answers[number] = message if message[0] == ANSWER else None
                    waits = [wait for wait in waits if wait != number]
        return list(answers.values())

    def extension(self, name):
        """(the code of its requests, that of its first event), or None if the server does not have it."""
        answer, = self.ask((HAS_EXTENSION, 0, struct.pack("=Hxx", len(name)) + name.encode()))
        return (answer[9], answer[10]) if answer and answer[8] else None

    def atom(self, *names):
        """The numbers X11 uses for these names."""
        new = [name for name in names if name not in self.atoms]
        for name, answer in zip(new, self.ask(*((INTERN_ATOM, 0, struct.pack("=Hxx", len(name)) + name.encode()) for name in new))):
            self.atoms[name], = struct.unpack_from("=I", answer, 8)
        return [self.atoms[name] for name in names]

    def properties(self, windows, names):
        """[{name: value}] for each window: a list of numbers, or a text. What a window does not have is empty."""
        atoms = self.atom(*names)
        answers = iter(self.ask(*((GET_PROPERTY, 0, struct.pack("=IIIII", window, atom, 0, 0, 1 << 14)) for window in windows for atom in atoms)))
        return [{name: self._value(next(answers)) for name in names} for _ in windows]

    @staticmethod
    def _value(answer):
        if not answer or not answer[1]:
            return ()
        count, = struct.unpack_from("=I", answer, 16)
        if answer[1] == 32:
            return struct.unpack_from(f"={count}I", answer, 32)
        return answer[32:32 + count * answer[1] // 8].decode(errors="replace")

    # ---- the clocks of the server

    def clock(self, name):
        """The number of one: IDLETIME, the milliseconds since somebody touched something, or SERVERTIME. None if it has no such one."""
        if self.clocks is None:
            self.sync, self.clocks = self.extension("SYNC"), {}
            answer = self.sync and self.ask((self.sync[0], 0, b"\3\1"), (self.sync[0], 1))[1]
            at = 32
            for _ in range(struct.unpack_from("=I", answer, 8)[0] if answer else 0):
                number, size = struct.unpack_from("=I8xH", answer, at)
                self.clocks[answer[at + 14:at + 14 + size].decode(errors="replace")] = number
                at += len(_filled(b" " * (14 + size)))
        return self.clocks.get(name)

    def read(self, clock):
        answer, = self.ask((self.sync[0], 5, struct.pack("=I", clock)))
        high, low = struct.unpack_from("=iI", answer, 8) if answer else (0, 0)
        return (high << 32) + low

    # ---- to do something

    def time(self):
        """What the server's clock says now. A window manager compares it with when a key was last pressed."""
        clock = self.clock("SERVERTIME")
        return self.read(clock) & 0xFFFFFFFF if clock else 0

    def request(self, window, name, *values):
        """Asks the window manager for something, as a panel would."""
        kind, = self.atom(name)
        event = struct.pack("=BBHII5I", 33, 32, 0, window, kind, *values, *[0] * (5 - len(values)))
        self.tell(SEND_EVENT, 0, struct.pack("=II", self.root, 0x180000) + event)
        self.ask((HAS_EXTENSION, 0, struct.pack("=Hxx", 4) + b"SYNC"))      # with this answer it has arrived, and the connection may end

    def listen_to(self, window):
        """From now on it is told here when a property of this window changes."""
        self.tell(SET_WINDOW, 0, struct.pack("=III", window, 0x800, 0x400000))
