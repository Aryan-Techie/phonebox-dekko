"""A stand-in for KDE: a message bus with a window manager on it that takes scripts. It does not run them, but looks what
they want. What a real one makes of them is in docs/TESTING.md."""
import json
import re
import socket
import threading

from dekko_helper.linux.bus import ANSWER, ANSWERS, BUS, CALL, ERROR, INTERFACE, MEMBER, PATH, SENDER, pack, unpack

KWIN = ":1.7"


class FakeKWin:
    def __init__(self, runtime, runs=True):
        self.runs, self.asked, self.scripts, self.waiting, self.links, self.answers = runs, [], {}, [], {}, []
        self.windows = []      # [id, class, title], the newest first
        self.small = set()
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
            threading.Thread(target=self._serve, args=(link, f":1.{len(self.links) + 20}"), daemon=True).start()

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
                self._answer(link, name, message)
            elif message:
                self.answers.append(message.fields[ANSWERS])

    def _answer(self, link, name, message):
        member, values = message.fields[MEMBER], message.values
        if member == "GetNameOwner" and not self.runs:
            return link.sendall(pack(ERROR, 1, {SENDER: BUS, ANSWERS: message.serial}, ["Could not get owner of name"]))
        if member == "loadScript":
            with open(values[0], encoding="utf-8") as file:
                self.scripts[values[1]] = file.read()
            self.waiting.append(values[1])
        if member == "unloadScript":
            self.scripts.pop(values[0], None)
        answer = {"Hello": [name], "GetNameOwner": [KWIN]}.get(member, [])
        link.sendall(pack(ANSWER, 1, {SENDER: BUS if member in ("Hello", "GetNameOwner") else KWIN, ANSWERS: message.serial}, answer))
        if member == "start":
            for script in [self.scripts[one] for one in self.waiting if one in self.scripts]:
                self._run(script)
            self.waiting.clear()

    def _run(self, script):
        wanted = re.search(r'String\(one\.internalId\) === "([^"]+)"', script)
        if wanted:
            window = next(window for window in self.windows if window[0] == wanted[1])
            what = "close" if "one.closeWindow()" in script else "show"
            self.asked.append(f"{what} {window[0]}")
            self.windows.remove(window)
            if what == "show":
                self.windows.insert(0, window)
            self.changed()
        self._tell(script, "ready")

    def _tell(self, script, what, sender=KWIN):
        link = self.links.get(json.loads(re.search(r"const TO = (.+);", script)[1]))
        windows = [{"id": id, "kind": kind, "title": title, "process": 40 + n, "front": n == 0, "small": id in self.small} for n, (id, kind, title) in enumerate(self.windows)][::-1]
        if link:
            link.sendall(pack(CALL, 99, {SENDER: sender, PATH: "/dekko", INTERFACE: "in.aroice.Dekko", MEMBER: what}, [json.dumps({"windows": windows, "screen": "DP-1"})]))

    def changed(self, sender=KWIN):
        """What the script that stays says of itself."""
        if "dekko-watcher" in self.scripts:
            self._tell(self.scripts["dekko-watcher"], "changed", sender)

    def close(self):
        self.link.close()
        for link in list(self.links.values()):
            link.close()
