"""A stand-in for the message bus of a desktop. What is on it, a window manager for example, is a class of its own."""
import itertools
import re
import socket
import threading

from dekko_helper.linux.bus import ANSWER, ANSWERS, BUS, CALL, ERROR, SENDER, pack, unpack


class FakeBus:
    OWNER = ":1.7"      # the name of the program that answers everything here

    def __init__(self, runtime):
        self.links, self.answers = {}, []
        self.names = itertools.count(20)      # like a real bus, it never gives a name twice, not even that of a link that is gone
        self.link = socket.socket(socket.AF_UNIX)
        self.link.bind(str(runtime / "bus"))
        self.link.listen()
        threading.Thread(target=self._accept, daemon=True).start()

    def _accept(self):
        while True:
            try:
                link = self.link.accept()[0]
            except OSError:
                return
            threading.Thread(target=self._serve, args=(link, f":1.{next(self.names)}"), daemon=True).start()

    def _serve(self, link, name):
        said = b""
        while not said.endswith(b"BEGIN\r\n"):
            said += link.recv(1)
            if said.endswith(b"\r\n") and b"AUTH" in said and b"BEGIN" not in said:
                assert re.fullmatch(rb"\0AUTH EXTERNAL [0-9a-f]+\r\n", said), said
                link.sendall(b"OK 0123456789abcdef\r\n")
        self.links[name], data = link, b""
        while True:
            try:
                part = link.recv(3)      # in pieces, as it may come
            except OSError:
                part = b""
            if not part:
                self.links.pop(name, None)
                return link.close()
            data += part
            message, data = unpack(data)
            if message and message.kind == CALL:
                self.asks(link, name, message)
            elif message:
                self.answers.append(message.fields[ANSWERS])

    def asks(self, link, name, message):
        raise NotImplementedError

    def answer(self, link, message, *values, by=None):
        link.sendall(pack(ANSWER, 1, {SENDER: by or self.OWNER, ANSWERS: message.serial}, values))

    @staticmethod
    def refuse(link, message, why):
        link.sendall(pack(ERROR, 1, {SENDER: BUS, ANSWERS: message.serial}, [why]))

    def close(self):
        self.link.close()
        for link in list(self.links.values()):
            try:
                link.shutdown(socket.SHUT_RDWR)      # on Linux a close alone does nothing while another thread reads from it
            except OSError:      # its other end was faster
                continue
            link.close()
