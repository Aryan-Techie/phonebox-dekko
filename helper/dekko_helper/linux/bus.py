"""The message bus of the desktop (D-Bus), as much of it as KDE and GNOME need: to call something, to be called back, and to
hear what is announced. This way nothing has to be installed for it. It reads every kind of value, and writes the few it needs."""
import os
import re
import socket
import struct
from collections import namedtuple
from urllib.parse import unquote

from .programs import RUNTIME

CALL, ANSWER, ERROR, SIGNAL = 1, 2, 3, 4
WANTS_NO_ANSWER = 1
PATH, INTERFACE, MEMBER, _, ANSWERS, TO, SENDER, SIGNATURE = range(1, 9)      # the numbers of the fields in front of a message
MOST = 16 * 1024 * 1024
BUS = "org.freedesktop.DBus"
NUMBERS = {"y": (1, "B"), "n": (2, "h"), "q": (2, "H"), "i": (4, "i"), "u": (4, "I"), "b": (4, "I"), "h": (4, "I"), "x": (8, "q"), "t": (8, "Q"), "d": (8, "d")}      # how long, and Python's name
STANDS = {**{type: size for type, (size, _) in NUMBERS.items()}, "s": 4, "o": 4, "a": 4, "(": 8, "{": 8}      # a value begins at a multiple of this

Message = namedtuple("Message", "kind flags serial fields values")


class Long(int):
    """A number the other side wants in 64 bits."""


def _text(value):
    data = value.encode()
    return struct.pack("<I", len(data)) + data + b"\0"


def _pad(data, to):
    return data + b"\0" * (-len(data) % to)


def pack(kind, serial, fields, values=()):
    """A message with texts and numbers in it, lists of texts, and yes or no as a property wants it. `fields` is {number: value}."""
    body, types = b"", ""
    for value in values:
        if isinstance(value, str):
            types, body = types + "s", _pad(body, 4) + _text(value)
        elif isinstance(value, bool):
            types, body = types + "v", _pad(body + b"\1b\0", 4) + struct.pack("<I", value)
        elif isinstance(value, list):      # of texts
            texts = b""
            for text in value:
                texts = _pad(texts, 4) + _text(text)
            types, body = types + "as", _pad(body, 4) + struct.pack("<I", len(texts)) + texts
        elif isinstance(value, Long):
            types, body = types + "t", _pad(body, 8) + struct.pack("<Q", value)
        else:
            types, body = types + "u", _pad(body, 4) + struct.pack("<I", value)
    if types:
        fields = {**fields, SIGNATURE: types}
    head = b""
    for number, value in fields.items():
        type = {PATH: "o", ANSWERS: "u", SIGNATURE: "g"}.get(number, "s")
        head = _pad(head, 8) + bytes([number, 1]) + type.encode() + b"\0"
        head += struct.pack("<I", value) if type == "u" else bytes([len(value)]) + value.encode() + b"\0" if type == "g" else _text(value)
    return _pad(b"l" + bytes([kind, 0, 1]) + struct.pack("<III", len(body), serial, len(head)) + head, 8) + body


def _after(types):
    """The types behind the first whole one: "as" and "(iis)" are one each."""
    if types[0] == "a":
        return _after(types[1:])
    depth = 0
    for at, type in enumerate(types, 1):
        depth += (type in "({") - (type in ")}")
        if not depth:
            break
    return types[at:]


class _Reader:
    def __init__(self, data, at, order):
        self.data, self.at, self.order = data, at, order

    def take(self, types):
        """The value of the first type in `types`. Bytes stay bytes, a list of pairs is a dictionary, and what may be anything is
        what it is."""
        type = types[0]
        self.at += -self.at % STANDS.get(type, 1)
        if type in NUMBERS:
            size, form = NUMBERS[type]
            value, = struct.unpack_from(self.order + form, self.data, self.at)
            self.at += size
            return bool(value) if type == "b" else value
        if type in "sog":
            size = self.take("y" if type == "g" else "u")
            self.at += size + 1
            return self.data[self.at - size - 1:self.at - 1].decode(errors="replace")
        if type == "v":
            return self.take(self.take("g"))
        if type not in "a({" or types[1:2] in ("", ")", "}"):
            raise ConnectionError("a value nobody knows")
        if type != "a":
            return tuple(self.all(types[1:]))
        size, inner, found = self.take("u"), types[1:], []
        self.at += -self.at % STANDS.get(inner[0], 1)
        end = self.at + size
        if inner[0] == "y":      # a picture has a million of them
            self.at = end
            return self.data[end - size:end]
        while self.at < end:
            found.append(self.take(inner))
        return dict(found) if inner[0] == "{" else found

    def all(self, types):
        """One value after the other, up to the end or the bracket that closes."""
        found = []
        while types and types[0] not in ")}":
            found.append(self.take(types))
            types = _after(types)
        return found


def unpack(data):
    """The first message in `data` and what comes after it, or None and `data` when it is not all there yet."""
    if len(data) < 16:
        return None, data
    order = {b"l": "<", b"B": ">"}.get(data[:1])
    if not order or data[3] != 1:
        raise ConnectionError("not a message")
    size, serial, fields_size = struct.unpack_from(order + "III", data, 4)
    start = 16 + fields_size + -fields_size % 8
    if size > MOST or fields_size > MOST:
        raise ConnectionError("a message too long")
    if len(data) < start + size:
        return None, data
    fields, reader = {}, _Reader(data, 16, order)
    while reader.at < 16 + fields_size:
        reader.at += -reader.at % 8
        number = data[reader.at]
        reader.at += 1
        type = reader.take("g")
        if type not in ("s", "o", "g", "u"):
            raise ConnectionError("a field nobody knows")
        fields[number] = reader.take(type)
    values = _Reader(data[start:start + size], 0, order).all(fields.get(SIGNATURE, ""))
    return Message(data[1], data[2], serial, fields, values), data[start + size:]


class Bus:
    def __init__(self):
        self.serial, self.data, self.heard = 0, b"", []
        self.link = self._connect(os.environ.get("DBUS_SESSION_BUS_ADDRESS") or f"unix:path={RUNTIME}/bus")
        try:
            self.link.sendall(b"\0AUTH EXTERNAL " + str(os.getuid()).encode().hex().encode() + b"\r\n")
            said = b""
            while not said.endswith(b"\r\n"):
                part = self.link.recv(1)
                if not part:
                    raise ConnectionError("the bus closed the connection")
                said += part
            if not said.startswith(b"OK "):
                raise ConnectionError("the bus refused")
            self.link.sendall(b"BEGIN\r\n")
            self.name = self.call(BUS, "/org/freedesktop/DBus", BUS, "Hello")[0]
        except (OSError, IndexError):
            self.close()
            raise

    @staticmethod
    def _connect(addresses):
        for address in addresses.split(";"):
            found = re.match(r"unix:(?:.*,)?(path|abstract)=([^,]+)", address)
            if not found:
                continue
            link = socket.socket(socket.AF_UNIX)
            link.settimeout(3)
            try:
                link.connect(("\0" if found[1] == "abstract" else "") + unquote(found[2]))
                return link
            except OSError:
                link.close()
        raise ConnectionError("no message bus")

    def close(self):
        self.link.close()

    def _next(self):
        """The next message. Whoever calls something here gets an empty answer, so that nobody waits for one."""
        while True:
            message, self.data = unpack(self.data)
            if message:
                break
            part = self.link.recv(65536)
            if not part:
                raise ConnectionError("the bus closed the connection")
            self.data += part
        return self._answered(message)

    def _answered(self, message):
        if message.kind in (CALL, SIGNAL):
            self.heard.append(message)
            if message.kind == CALL and not message.flags & WANTS_NO_ANSWER and SENDER in message.fields:
                self.serial += 1
                self.link.sendall(pack(ANSWER, self.serial, {TO: message.fields[SENDER], ANSWERS: message.serial}))
        return message

    def call(self, to, path, interface, member, *values):
        self.serial += 1
        serial = self.serial
        self.link.sendall(pack(CALL, serial, {PATH: path, TO: to, INTERFACE: interface, MEMBER: member}, values))
        while True:
            message = self._next()
            if message.fields.get(ANSWERS) == serial:
                if message.kind == ERROR:
                    raise OSError(f"{member}: {(message.values or ['no'])[0]}")
                return message.values

    def announce(self, interface, path, more=""):
        """From now on it is heard here what is announced there."""
        self.call(BUS, "/org/freedesktop/DBus", BUS, "AddMatch", f"type='signal',interface='{interface}',path='{path}'{more}")

    def hear(self, member, sender):
        """Waits until `sender` calls `member` here, and gives the texts it brought."""
        while True:
            for message in self.heard:
                if message.fields.get(MEMBER) == member and message.fields.get(SENDER) == sender:
                    self.heard.remove(message)
                    return message.values
            self._next()

    def take(self, data):
        """For whoever reads from `link` themself: the calls and announcements that have come with `data`."""
        self.data += data
        while True:
            message, self.data = unpack(self.data)
            if not message:
                break
            self._answered(message)
        heard, self.heard = self.heard, []
        return heard


class Monitor(Bus):
    """A connection that hears what others call, and is thrown out if it ever says something itself."""

    def __init__(self, rules):
        super().__init__()
        try:
            self.call(BUS, "/org/freedesktop/DBus", "org.freedesktop.DBus.Monitoring", "BecomeMonitor", rules, 0)
            self.link.settimeout(None)
        except OSError:
            self.close()
            raise
        self.take(b"")      # what came along with the answer. Left there, it would only be found when the next one comes

    def _answered(self, message):
        if message.kind == CALL:
            self.heard.append(message)
        return message
