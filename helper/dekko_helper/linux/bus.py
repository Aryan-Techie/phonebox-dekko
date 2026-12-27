"""The message bus of the desktop (D-Bus), as much of it as KDE's window manager needs: to call something, and to be called
back. This way nothing has to be installed for it. Only texts, numbers and yes or no are understood."""
import os
import re
import socket
import struct
from collections import namedtuple
from urllib.parse import unquote

from .programs import RUNTIME

CALL, ANSWER, ERROR = 1, 2, 3
WANTS_NO_ANSWER = 1
PATH, INTERFACE, MEMBER, _, ANSWERS, TO, SENDER, SIGNATURE = range(1, 9)      # the numbers of the fields in front of a message
MOST = 16 * 1024 * 1024
BUS = "org.freedesktop.DBus"

Message = namedtuple("Message", "kind flags serial fields values")


def _text(value):
    data = value.encode()
    return struct.pack("<I", len(data)) + data + b"\0"


def _pad(data, to):
    return data + b"\0" * (-len(data) % to)


def pack(kind, serial, fields, texts=()):
    """A message with nothing but texts in it. `fields` is {number: value}."""
    body = b""
    for text in texts:
        body = _pad(body, 4) + _text(text)
    if texts:
        fields = {**fields, SIGNATURE: "s" * len(texts)}
    head = b""
    for number, value in fields.items():
        type = {PATH: "o", ANSWERS: "u", SIGNATURE: "g"}.get(number, "s")
        head = _pad(head, 8) + bytes([number, 1]) + type.encode() + b"\0"
        head += struct.pack("<I", value) if type == "u" else bytes([len(value)]) + value.encode() + b"\0" if type == "g" else _text(value)
    return _pad(b"l" + bytes([kind, 0, 1]) + struct.pack("<III", len(body), serial, len(head)) + head, 8) + body


class _Reader:
    def __init__(self, data, at, order):
        self.data, self.at, self.order = data, at, order

    def take(self, type):
        if type == "g":
            size = self.data[self.at]
            self.at += size + 2
            return self.data[self.at - size - 1:self.at - 1].decode()
        self.at += -self.at % 4
        value, = struct.unpack_from(self.order + ("i" if type == "i" else "I"), self.data, self.at)
        self.at += 4
        if type in "so":
            self.at += value + 1
            return self.data[self.at - value - 1:self.at - 1].decode(errors="replace")
        return bool(value) if type == "b" else value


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
    reader, values = _Reader(data[start:start + size], 0, order), []
    for type in fields.get(SIGNATURE, ""):
        if type not in "sobiu":
            break
        values.append(reader.take(type))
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
        if message.kind == CALL:
            self.heard.append(message)
            if not message.flags & WANTS_NO_ANSWER and SENDER in message.fields:
                self.serial += 1
                self.link.sendall(pack(ANSWER, self.serial, {TO: message.fields[SENDER], ANSWERS: message.serial}))
        return message

    def call(self, to, path, interface, member, *texts):
        self.serial += 1
        serial = self.serial
        self.link.sendall(pack(CALL, serial, {PATH: path, TO: to, INTERFACE: interface, MEMBER: member}, texts))
        while True:
            message = self._next()
            if message.fields.get(ANSWERS) == serial:
                if message.kind == ERROR:
                    raise OSError(f"{member}: {(message.values or ['no'])[0]}")
                return message.values

    def hear(self, member, sender):
        """Waits until `sender` calls `member` here, and gives the texts it brought."""
        while True:
            for message in self.heard:
                if message.fields.get(MEMBER) == member and message.fields.get(SENDER) == sender:
                    self.heard.remove(message)
                    return message.values
            self._next()

    def take(self, data):
        """For whoever reads from `link` themself: the calls that have come with `data`."""
        self.data += data
        while True:
            message, self.data = unpack(self.data)
            if not message:
                break
            self._answered(message)
        heard, self.heard = self.heard, []
        return heard
