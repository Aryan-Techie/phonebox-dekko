"""A stand-in for KDE: a message bus with a window manager on it that takes scripts. It does not run them, but looks what
they want. What a real one makes of them is in docs/TESTING.md."""
import json
import re

from dekko_helper.linux.bus import BUS, CALL, INTERFACE, MEMBER, PATH, SENDER, pack
from messagebus import FakeBus


class FakeKWin(FakeBus):
    def __init__(self, runtime, runs=True):
        self.runs, self.asked, self.scripts, self.waiting = runs, [], {}, []
        self.windows = []      # [id, class, title], the newest first
        self.small = set()
        self.silent = False      # whether Plasma keeps notifications to itself. None: it does not run yet
        super().__init__(runtime)

    def asks(self, link, name, message):
        member, values = message.fields[MEMBER], message.values
        if member == "Hello":
            return self.answer(link, message, name, by=BUS)
        if not self.runs:
            return self.refuse(link, message, "Could not get owner of name")
        if member == "GetNameOwner":
            return self.answer(link, message, self.OWNER, by=BUS)
        if self.silent is not None and (member, *values) == ("Get", "org.freedesktop.Notifications", "Inhibited"):
            return self.answer(link, message, self.silent)
        if self.silent is not None and (member, *values) == ("invokeShortcut", "toggle do not disturb"):
            self.silent = not self.silent
            return self.answer(link, message)
        if message.fields[INTERFACE] != "org.kde.kwin.Scripting":
            return self.refuse(link, message, "The name is not activatable")
        if member == "loadScript":
            with open(values[0], encoding="utf-8") as file:
                self.scripts[values[1]] = file.read()
            self.waiting.append(values[1])
        if member == "unloadScript":
            self.scripts.pop(values[0], None)
        self.answer(link, message)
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

    def _tell(self, script, what, sender=FakeBus.OWNER):
        link = self.links.get(json.loads(re.search(r"const TO = (.+);", script)[1]))
        windows = [{"id": id, "kind": kind, "title": title, "process": 40 + n, "front": n == 0, "small": id in self.small} for n, (id, kind, title) in enumerate(self.windows)][::-1]
        if link:
            link.sendall(pack(CALL, 99, {SENDER: sender, PATH: "/dekko", INTERFACE: "in.aroice.Dekko", MEMBER: what}, [json.dumps({"windows": windows, "screen": "DP-1"})]))

    def changed(self, sender=FakeBus.OWNER):
        """What the script that stays says of itself."""
        if "dekko-watcher" in self.scripts:
            self._tell(self.scripts["dekko-watcher"], "changed", sender)
