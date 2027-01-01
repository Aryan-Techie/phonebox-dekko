"""What tells the watcher that something changed: a tap, the window manager, the sound server, and the desktop when nobody
is there. Each of them speaks up by itself, so in between nothing runs."""
import os
import selectors
import socket
import subprocess
import time

from ..common import log
from . import desktop, notices, theme
from .folders import Folders
from .idle import watch
from .programs import RUNTIME, get_ready

TAPS = RUNTIME / "dekko-taps.sock"      # every helper a tap on the phone starts says so here, and the dots follow at once


def tell_watcher(what=b"tap"):
    """Called by a command that may have changed something the watcher shows."""
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as link:
        try:
            link.sendto(what, str(TAPS))
        except OSError:
            pass      # nobody is watching


class Ears:
    def __init__(self, watcher):
        self.watcher, self.desktop, self.idle, self.sound, self.folders, self.notices = watcher, None, None, None, None, None
        self.looks, self.look_at = 0, 0      # how often a desktop was looked for, and when to look again
        self.selector = selectors.DefaultSelector()

    def open(self):
        TAPS.unlink(missing_ok=True)
        taps = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        taps.bind(str(TAPS))
        self.selector.register(taps, selectors.EVENT_READ, self.on_tap)
        if self.watcher.config["theme"] == "desktop":
            try:
                self.folders = Folders()
                self.selector.register(self.folders, selectors.EVENT_READ, self.on_folder)
            except (OSError, AttributeError):      # no inotify here
                self.folders = None      # the look every two seconds has to do
        self.look()
        self.listen_to_sound()
        return "" if self.desktop else "No window manager Dekko can talk to yet: Hyprland, Sway, i3, niri, KDE's, one on X11, or GNOME's with its extension Window Calls"

    def wait(self, seconds):
        for key, _ in self.selector.select(seconds):
            key.data(key.fileobj)

    def quiet(self):
        """{name of a wait: whether nobody has touched anything for that long}"""
        return self.idle.now if self.idle else {}

    def is_dark(self):
        return bool(self.desktop and self.desktop.is_dark())

    def look(self):
        """At login the watcher may run before the desktop does, and a desktop can end and start again."""
        if self.folders:
            self.folders.watch(theme.folders())      # one of them may have come since
        if not self.desktop and time.monotonic() >= self.look_at:
            # Every ten seconds for the first two minutes. Later it is most likely a desktop Dekko cannot talk to
            self.looks += 1
            self.look_at = time.monotonic() + (0 if self.looks < 12 else 60)
            get_ready(newer=True)      # it also says where apps are
            self.watcher.find_apps()
            self.desktop = desktop.find()
            if self.desktop:
                try:
                    link = self.desktop.listen()
                except OSError:
                    self.desktop = None
                    return
                self.selector.register(link, selectors.EVENT_READ, self.on_windows)
                log(f"connected to {type(self.desktop).__name__}")
                self.watcher.soon("windows", 0)
        if self.watcher.notices and not self.notices:
            try:
                self.notices = notices.Listener()
                self.selector.register(self.notices, selectors.EVENT_READ, self.on_notice)
            except OSError:
                self.notices = None      # no bus yet, or one that lets nobody listen
        if self.watcher.waits and not self.idle:      # GNOME tells this also when it tells nothing about windows
            try:
                self.idle = watch(self.watcher.waits)
            except OSError:
                return      # not there yet, or a desktop that does not say
            self.selector.register(self.idle, selectors.EVENT_READ, self.on_idle)

    def look_closely(self):
        """Every two seconds. There is nothing here that would not have said so itself."""

    def lose_desktop(self):
        for key in list(self.selector.get_map().values()):
            if key.data == self.on_windows:
                self.selector.unregister(key.fileobj)
                key.fileobj.close()
        self.desktop, self.looks, self.look_at = None, 0, 0

    def listen_to_sound(self):
        if self.sound and self.sound.poll() is None:
            return
        try:
            self.sound = subprocess.Popen(["pactl", "subscribe"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env={**os.environ, "LC_ALL": "C.UTF-8"})
            self.selector.register(self.sound.stdout, selectors.EVENT_READ, self.on_sound)
        except OSError:
            self.sound = None

    # ---- what is heard

    def on_tap(self, link):
        self.watcher.hear(link.recv(64))

    def on_folder(self, folders):
        if folders.read():
            folders.watch(theme.folders())
            self.watcher.soon("theme", .02)

    def on_idle(self, idle):
        try:
            if idle.read():
                self.watcher.soon("away", 0)
        except OSError:
            self.selector.unregister(idle)
            idle.close()
            self.idle = None

    def on_notice(self, listener):
        try:
            for notice in listener.read():
                self.watcher.pass_on(*notice)
        except OSError:
            self.selector.unregister(listener)
            listener.close()
            self.notices = None

    def on_windows(self, link):
        try:
            data = link.recv(65536)
        except OSError:
            data = b""
        if not data:
            self.lose_desktop()
        elif self.desktop.is_change(data):
            self.watcher.soon("windows", .15)

    def on_sound(self, pipe):
        data = os.read(pipe.fileno(), 65536)
        if not data:      # the sound server went away; the round every minute looks again
            self.selector.unregister(pipe)
            self.sound = None
            return
        if b"on sink #" in data or b"on server" in data:
            self.watcher.soon("outputs", .4)      # one change is announced several times
        if b"on source" in data:      # a microphone, or an app that records with one
            self.watcher.soon("live", .2)
