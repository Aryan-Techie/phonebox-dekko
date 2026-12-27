"""A stand-in for GNOME with its extension Window Calls: a list of windows, two ways to change it, and the news about it."""
import json
import time

from dekko_helper.linux.bus import BUS, INTERFACE, MEMBER, PATH, SENDER, SIGNAL, pack
from messagebus import FakeBus

WINDOWS, IDLE, NEWS = "org.gnome.Shell.Extensions.Windows", "org.gnome.Mutter.IdleMonitor", "org.gnome.Shell.Introspect"
SAVER = "org.gnome.ScreenSaver"


class FakeGnome(FakeBus):
    def __init__(self, runtime, extension=True):
        self.extension, self.asked, self.rules, self.watches, self.long_away = extension, [], {}, {}, ()
        self.windows = []      # [id, class, title], the newest first
        self.small, self.locked, self.says_so, self.overview = set(), False, False, True
        super().__init__(runtime)

    def asks(self, link, name, message):
        member, values, interface = message.fields[MEMBER], message.values, message.fields[INTERFACE]
        if member == "Hello":
            return self.answer(link, message, name, by=BUS)
        if member == "AddMatch":
            self.rules.setdefault(name, []).append(values[0])
            return self.answer(link, message, by=BUS)
        if interface == IDLE:
            number = len(self.watches) + 1
            self.watches[number] = (name, values[0] if values else 0)
            if values and values[0] in self.long_away:
                self.announce(IDLE, "/org/gnome/Mutter/IdleMonitor/Core", "WatchFired", number, only=name)
            return self.answer(link, message, number)
        if interface == SAVER:
            return self.answer(link, message, int(self.says_so))
        if member == "Set":
            self.overview = False
            return self.answer(link, message)
        if interface != WINDOWS or not self.extension or self.locked:
            return self.refuse(link, message, "Object does not exist at path “/org/gnome/Shell/Extensions/Windows”")
        if member == "List":
            panel = {"id": 1, "wm_class": "gjs", "title": "panel", "window_type": 2, "focus": False, "pid": 9}
            return self.answer(link, message, json.dumps([panel] + [
                {"id": id, "wm_class": kind, "title": title, "window_type": 0, "focus": n == 0, "pid": 40 + n} for n, (id, kind, title) in enumerate(self.windows)][::-1]))
        window = next(window for window in self.windows if window[0] == values[0])
        if member == "Details":
            return self.answer(link, message, json.dumps({"id": window[0], "minimized": window[0] in self.small}))
        self.asked.append(f"{member} {window[0]}")
        self.windows.remove(window)
        if member == "Activate":
            self.windows.insert(0, window)
        self.answer(link, message)
        self.changed()

    def announce(self, interface, path, member, *values, only=None):
        for name, link in list(self.links.items()):
            if any(f"interface='{interface}'" in rule for rule in self.rules.get(name, [])) and only in (None, name):
                link.sendall(pack(SIGNAL, 99, {SENDER: self.OWNER, PATH: path, INTERFACE: interface, MEMBER: member}, values))

    def changed(self):
        self.announce(NEWS, "/org/gnome/Shell/Introspect", "RunningApplicationsChanged")

    def starts_again(self):
        self.watches.clear()
        self.announce(BUS, "/org/freedesktop/DBus", "NameOwnerChanged", IDLE, ":1.7", "")

    def lock(self, on):
        """The extension goes first, then GNOME says that it is locked."""
        self.locked = on
        self.changed()
        time.sleep(.4)
        self.says_so = on
        self.announce(SAVER, "/org/gnome/ScreenSaver", "ActiveChanged", int(on))

    def fire(self, seconds):
        """Nobody has touched anything for so long. 0: somebody is back."""
        for number, (name, after) in list(self.watches.items()):
            if after == seconds * 1000:
                self.announce(IDLE, "/org/gnome/Mutter/IdleMonitor/Core", "WatchFired", number, only=name)
