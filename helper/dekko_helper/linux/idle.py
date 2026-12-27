"""Tells when nobody has touched the keyboard or mouse for a while. Wayland desktops say so themselves (ext-idle-notify:
Hyprland, Sway, niri, KDE), and leave out the time in which a film or a call keeps the screen on. This speaks just enough
of the protocol to ask: nothing has to be installed, and nothing runs in between. GNOME does the same over the message bus."""
import os
import socket
import struct

from .bus import BUS, INTERFACE, MEMBER, Bus, Long
from .programs import RUNTIME

DISPLAY, REGISTRY, SEAT, NOTIFIER, FIRST = 1, 2, 3, 4, 5      # the numbers this connection gives its objects


def _text(value):
    data = value.encode() + b"\0"
    return struct.pack("=I", len(data)) + data + b"\0" * (-len(data) % 4)


class Idle:
    """`waits` is {name: seconds}. `now` says for each name whether it has been quiet for that long."""

    def __init__(self, waits):
        self.waits, self.now, self.data, self.found = waits, dict.fromkeys(waits, False), b"", {}
        self.names = {FIRST + i: name for i, name in enumerate(waits)}
        self.link = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.link.settimeout(2)
        try:
            self.link.connect(str(RUNTIME / os.environ.get("WAYLAND_DISPLAY", "wayland-0")))      # a full path stays as it is
            self._send(DISPLAY, 1, struct.pack("=I", REGISTRY))
        except OSError:
            self.close()
            raise

    def fileno(self):
        return self.link.fileno()

    def close(self):
        self.link.close()

    def _send(self, target, what, body=b""):
        self.link.sendall(struct.pack("=II", target, (len(body) + 8) << 16 | what) + body)

    def read(self):
        """To be called when there is something to read. True when `now` changed; OSError when the desktop is gone."""
        data, before = self.link.recv(65536), dict(self.now)
        if not data:
            raise ConnectionError("the desktop closed the connection")
        self.data += data
        while len(self.data) >= 8:
            sender, word = struct.unpack_from("=II", self.data)
            size = word >> 16
            if size < 8:
                raise ConnectionError("not a Wayland message")
            if len(self.data) < size:
                break
            body, self.data = self.data[8:size], self.data[size:]
            self._hear(sender, word & 0xFFFF, body)
        return self.now != before

    def _hear(self, sender, what, body):
        if sender == DISPLAY and what == 0:
            raise ConnectionError("the desktop refused")
        if sender == REGISTRY and what == 0:
            number, length = struct.unpack_from("=II", body)
            kind = body[8:8 + length - 1].decode()
            if kind in ("wl_seat", "ext_idle_notifier_v1") and kind not in self.found:
                self.found[kind] = number
                id = SEAT if kind == "wl_seat" else NOTIFIER
                self._send(REGISTRY, 0, struct.pack("=I", number) + _text(kind) + struct.pack("=II", 1, id))
                if len(self.found) == 2:
                    for id, name in self.names.items():
                        self._send(NOTIFIER, 1, struct.pack("=III", id, int(self.waits[name] * 1000), SEAT))
        elif sender in self.names and what in (0, 1):
            self.now[self.names[sender]] = what == 0


class GnomeIdle:
    """GNOME's own watch for the same, with Wayland and without."""
    PLACE = ("org.gnome.Mutter.IdleMonitor", "/org/gnome/Mutter/IdleMonitor/Core", "org.gnome.Mutter.IdleMonitor")

    def __init__(self, waits):
        self.now, self.back, self.bus = dict.fromkeys(waits, False), None, Bus()
        try:
            self.bus.announce(self.PLACE[2], self.PLACE[1])
            self.bus.announce(BUS, "/org/freedesktop/DBus", f",member='NameOwnerChanged',arg0='{self.PLACE[0]}'")
            self.names = {self.bus.call(*self.PLACE, "AddIdleWatch", Long(seconds * 1000))[0]: name for name, seconds in waits.items()}
            self._hear(b"")      # nobody may have been there for long already, and that has been told by now
        except OSError:
            self.close()
            raise

    def fileno(self):
        return self.bus.link.fileno()

    def close(self):
        self.bus.close()

    def read(self):
        data, before = self.bus.link.recv(65536), dict(self.now)
        if not data:
            raise ConnectionError("the desktop closed the connection")
        self._hear(data)
        return self.now != before

    def _hear(self, data):
        fired = self.bus.take(data)
        while fired:
            message = fired.pop(0)
            if message.fields.get(MEMBER) == "NameOwnerChanged":
                raise ConnectionError("GNOME has ended, and its watch with it")
            watch = message.values[0] if message.fields.get(INTERFACE) == self.PLACE[2] and message.fields.get(MEMBER) == "WatchFired" else None
            if watch in self.names:
                self.now[self.names[watch]] = True
                if self.back is None:      # this one tells only once that somebody is back
                    self.back = self.bus.call(*self.PLACE, "AddUserActiveWatch")[0]
                    fired += self.bus.take(b"")      # what came while that was asked
            elif watch and watch == self.back:
                self.now, self.back = dict.fromkeys(self.now, False), None


def watch(waits):
    """Whichever of the two this desktop has. OSError when it has none, or GNOME is still starting."""
    try:
        return GnomeIdle(waits)
    except OSError:
        if "GNOME" in os.environ.get("XDG_CURRENT_DESKTOP", "").split(":"):
            raise
        return Idle(waits)
