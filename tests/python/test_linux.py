"""Dekko for Linux against stand-ins for PhoneBox, Hyprland and the desktop's programs, so it runs on any computer. What
it does on a real one is in docs/TESTING.md."""
import base64
import copy
import io
import json
import os
import select
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
from urllib.parse import quote

from helpers import COMMANDS, CONFIG, ROOT, THEIRS, Home, RunsCommands, sleeping, until
from hyprland import FakeHyprland
from phonebox import FakePhoneBox
from wayland import FakeWayland
from xserver import FakeX

from dekko import icons, linux, stopwatch

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper import covers, meetings, notices, watcher  # noqa: E402
from dekko_helper.linux import apps, backdrop, bus, desktop, ears, idle, live, pictures, processes, programs, sound, system, theme  # noqa: E402
from dekko_helper.linux import notices as linux_notices  # noqa: E402
from gnome import FakeGnome  # noqa: E402
from kwin import FakeKWin  # noqa: E402
from messagebus import FakeBus  # noqa: E402

TOOLS = ("pactl", "makoctl", "loginctl", "systemd-run", "xdg-open", "editor", "chromium", "xdg-settings", "gsettings", "xfconf-query", "xdg-terminal-exec", "foot", "hyprlock", "playerctl")
SINKS = [
    {"name": "alsa_output.internal", "description": "Built-in Audio Analog Stereo", "active_port": "speaker", "properties": {"device.form_factor": "internal"},
     "ports": [{"name": "speaker", "type": "Speaker", "availability": "availability unknown"}, {"name": "headphones", "type": "Headphones", "availability": "not available"}]},
    {"name": "bluez_output.1", "description": "Studio Buds", "active_port": "x", "properties": {"device.bus": "bluetooth"}, "ports": [{"name": "x", "type": "Bluetooth", "availability": "available"}]},
    {"name": "alsa_output.hdmi", "description": "Desk Monitor", "active_port": "hdmi", "properties": {}, "ports": [{"name": "hdmi", "type": "HDMI", "availability": "not available"}]},
    {"name": "effects", "description": "Easy Effects", "active_port": None, "properties": {}, "ports": []},
]
SOURCES = [{"index": 1, "name": "speaker.monitor", "monitor_source": "speaker", "mute": False, "properties": {}},
           {"index": 2, "name": "usb", "monitor_source": "", "mute": False, "properties": {"device.class": "sound"}},
           {"index": 3, "name": "internal", "monitor_source": "", "mute": False, "properties": {}}]
RECORDERS = [{"source": 2, "corked": False, "properties": {"application.name": "Meet", "application.process.binary": "chromium"}},
             {"source": 1, "corked": False, "properties": {"application.name": "Screen recorder"}},      # hears what the loudspeaker plays, not you
             {"source": 2, "corked": False, "properties": {"application.name": "PulseAudio Volume Control", "application.process.binary": "pavucontrol"}},
             {"source": 3, "corked": True, "properties": {"application.name": "Asleep"}}]
CHOSEN = {"browsers": ["Chromium"], "theme": "desktop", "controls": {"focusShortcut": "auto", "hideOutputs": ["easy effects"]}, "shortcuts": {
    "grid": [{"name": "Editor", "app": "Text Editor"}, {"name": "Top", "app": "top"}, {"name": "Reader", "url": "https://example.com/reader"}, {"name": "Gone", "app": "No Such App"}], "dock": []}}
DESKTOP_FILES = {
    "org.example.Editor": "Name=Text Editor\nName[de]=Texteditor\nName[pt]=Editor simples\nName[pt_BR]=Editor de texto\nExec=editor --new %U\nIcon=org.example.Editor\nTerminal=false",
    "chromium": "Name=Chromium\nExec=chromium %U\nCategories=Network;WebBrowser;\nStartupWMClass=chromium",
    "top": "Name=top\nExec=top\nTerminal=true",
    "whatsapp": "Name=WhatsApp\nExec=omarchy-launch-webapp https://web.whatsapp.com/\nStartupWMClass=chrome-web.whatsapp.com__-Default",
    "foot": "Name=Foot\nExec=foot",
    "hidden": "Name=Hidden\nExec=true\nNoDisplay=true",
    "elsewhere": "Name=Elsewhere\nExec=true\nOnlyShowIn=GNOME;",
}


# a message as GLib sends one, with a picture and an app's id, caught on a real bus with `dbus-monitor --binary`
NOTIFY = base64.b64decode(
    "bAEAAUwBAAADAAAAtQAAAAEBbwAeAAAAL29yZy9mcmVlZGVza3RvcC9Ob3RpZmljYXRpb25zAAACAXMAHQAAAG9yZy5mcmVlZGVza3RvcC5Ob3RpZmljYXRpb25zAAAABgFzAB0AAABvcmcuZnJlZWRlc2t0b3AuTm90aWZpY2F0aW9ucwAA"
    "AAgBZwANc2lzc3Nhc2F7c3Z9aQAAAAAAAAMBcwAGAAAATm90aWZ5AAAJAXUAAAAAAAcBcwAEAAAAOjEuMQAAAAAQAAAAVGVsZWdyYW0gRGVza3RvcAAAAAAAAAAAAAAAAAAAAAAFAAAATWFyaWEAAAAGAAAATHVuY2g/AAAVAAAABwAAAGRl"
    "ZmF1bHQABAAAAE9wZW4AAAAA6AAAAAAAAAAHAAAAdXJnZW5jeQABeQABCgAAAGltYWdlLWRhdGEACihpaWliaWlheSkAAAAAAAACAAAAAQAAAAYAAAAAAAAACAAAAAMAAAAGAAAAAQIDBAUGAAAAAAAAAQAAAHgACChkYXtzdn0pAAAAAAAA"
    "APg/FgAAAAAAAAABAAAAYQACYXMAAAAGAAAAAQAAAGIAAAANAAAAZGVza3RvcC1lbnRyeQABcwAAAAAUAAAAb3JnLnRlbGVncmFtLmRlc2t0b3AAAAAAAAAAAAoAAABzZW5kZXItcGlkAAF4AAAAAAAAAJIQAAAAAAAA/////w==")

# what an app made with GTK calls instead on GNOME, caught on GNOME 48
GTK_NOTIFY = base64.b64decode(
    "bAEBATcBAAAEAAAAlgAAAAEBbwAWAAAAL29yZy9ndGsvTm90aWZpY2F0aW9ucwAAAgFzABUAAABvcmcuZ3RrLk5vdGlmaWNhdGlvbnMAAAAGAXMAFQAAAG9yZy5ndGsuTm90aWZpY2F0aW9ucwAAAAgBZwAHc3Nhe3N2fQAAAAADAXMADwAAAEFkZE5vdG"
    "lmaWNhdGlvbgAHAXMABQAAADoxLjEwAAAAFAAAAG9yZy5nbm9tZS5DYWxjdWxhdG9yAAAAAAYAAABjaGF0LTEAAAcBAAAAAAAABQAAAHRpdGxlAAFzAAAAAAUAAABNYXJpYQAAAAAAAAAEAAAAYm9keQABcwAGAAAATHVuY2g/AAAEAAAAaWNvbgAEKHN2"
    "KQAABgAAAHRoZW1lZAACYXMAACkAAAALAAAAbWFpbC11bnJlYWQAFAAAAG1haWwtdW5yZWFkLXN5bWJvbGljAAAAAAgAAABwcmlvcml0eQABcwAGAAAAbm9ybWFsAAAAAAAABwAAAGJ1dHRvbnMABmFhe3N2fQBHAAAAPwAAAAAAAAAFAAAAbGFiZWwAAX"
    "MAAAAABgAAAEFuc3dlcgAAAAAAAAYAAABhY3Rpb24AAXMAAAAKAAAAYXBwLmFuc3dlcgA=")


class Linux(Home):
    """A home folder on a computer with a desktop: a few apps, and stand-ins for its programs."""
    desktop, more = "Hyprland", {}

    def __init__(self, box, chosen=None, **more):
        super().__init__(box, chosen, computer="Linux", **more)
        self.short = tempfile.TemporaryDirectory(dir="/tmp")      # the path of a socket may not be long
        self.runtime, self.bin, self.state = Path(self.short.name), self.path / "bin", self.path / "state.json"
        self.bin.mkdir()
        for name in TOOLS:
            (self.bin / name).symlink_to(ROOT / "tests/fakes/linux/tool.py")
        (self.bin / "python3").symlink_to(sys.executable)
        (self.bin / "sh").symlink_to("/bin/sh")
        self.write_state(sink="alsa_output.internal", sinks=SINKS, quiet=False, locked=False)
        folder = self.path / ".local/share/applications"
        folder.mkdir(parents=True)
        for name, text in DESKTOP_FILES.items():
            (folder / f"{name}.desktop").write_text(f"[Desktop Entry]\nType=Application\n{text}\n[Desktop Action new]\nName=Not this one\nExec=false\n")

    def write_state(self, **values):
        now = json.loads(self.state.read_text()) if self.state.exists() else {}
        self.state.write_text(json.dumps({**now, **values}))

    def env(self, **more):
        env = super().env(DEKKO_TEST_STATE=str(self.state), XDG_RUNTIME_DIR=str(self.runtime), DBUS_SESSION_BUS_ADDRESS=f"unix:path={self.runtime}/bus", XDG_DATA_DIRS=str(self.path / "none"), XDG_CURRENT_DESKTOP=self.desktop, **more)
        return {**env, **self.more, "PATH": f"{ROOT}/tests/fakes/bin:{self.bin}"}      # nothing else: on a real desktop its own tools would lock the screen

    def helper(self, *words):
        done = subprocess.run([str(self.share / "bin/dekko-linux"), *words], env=self.env(), capture_output=True, text=True, timeout=30)
        self.said = done.stdout + done.stderr
        return done.returncode

    def called(self):
        """The programs that were started since the last time this was asked."""
        lines, self.seen = self.log.read_text().splitlines(), getattr(self, "seen", 0)
        new, self.seen = lines[self.seen:], len(lines)
        return new

    def ran(self, line):
        """Whether this program was started with these words. It may take a moment to start."""
        return until(lambda: line in self.log.read_text().splitlines())

    def close(self):
        super().close()
        self.short.cleanup()


class OnLinux(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)

    def home(self, chosen=CHOSEN, **more):
        home = Linux(self.box, chosen, **more)
        self.addCleanup(home.close)
        return home

    def installed(self, *args, **more):
        home = self.home(*args, **more)
        self.assertEqual(home.dekko("install"), 0, home.said)
        home.called()
        return home

    def pushed(self, key):
        return self.box.pushed.get("dekko-" + key, {}).get("data")


class Install(OnLinux):
    def test_puts_services_in_place_and_takes_them_out_again(self):
        home = self.home({**CHOSEN, "tasks": {"enabled": True}, "stopwatch": {"enabled": True}}, token=True)
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertEqual(sorted(place.name for place in home.agents.iterdir()), ["dekko-stopwatch.service", "dekko-tasks.service", "dekko-watcher.service"])
        self.assertIn(f'{home.share}/lib/dekko_stopwatch.py" watch\n', (home.agents / "dekko-stopwatch.service").read_text())
        self.assertIn(f'ExecStart="{home.share}/bin/dekko-linux" watch', (home.agents / "dekko-watcher.service").read_text())
        self.assertIn(f"systemctl --user enable {home.agents}/dekko-watcher.service\nsystemctl --user start dekko-watcher.service", home.log.read_text())
        shortcuts = {item["id"]: item for item in self.box.settings["shortcuts"]}
        self.assertEqual(shortcuts["dekko-open-editor"]["cmd"], "~/.local/share/dekko/bin/dekko-linux")
        self.assertIn("dekko-dnd", shortcuts)
        self.assertNotIn("Mac", json.dumps([shortcuts, self.box.settings["rules"]]))
        first = copy.deepcopy(self.box.settings)
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertEqual(self.box.settings, first)
        home.running.write_text("")
        home.dekko("status")
        self.assertIn("Watcher: running", home.said)
        self.assertEqual(home.dekko("uninstall"), 0, home.said)
        self.assertEqual(self.box.settings, THEIRS)
        self.assertEqual(list(home.agents.iterdir()), [])
        self.assertFalse(home.share.exists())

    def test_first_config_suits_the_computer(self):
        home = self.home(None)
        self.assertEqual(home.dekko("install", LC_ALL="pt_BR.UTF-8"), 0, home.said)
        first = json.loads(home.config.read_text())
        self.assertEqual(first["locale"], "pt-BR")
        self.assertEqual(first["shortcuts"], {"grid": [{"name": "Text Editor", "app": "Text Editor"}], "dock": [{"name": "Terminal", "app": "Foot"}, {"name": "Browser", "app": "Chromium"}]})
        home.write_config({**first, "phonebox": self.box.address})
        self.assertEqual(home.dekko("install"), 0, home.said)

    def test_phoneboxs_picture_takes_the_place_of_the_desktops(self):
        home = self.installed({**CHOSEN, "wallpaper": True})
        self.box.pushed["dekko-wallpaper"] = {"data": "data:image/jpeg;base64,AAAA"}
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertIn("dekko-wallpaper", self.box.pushed)
        home.write_config({**CHOSEN, "wallpaper": "phonebox"})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertNotIn("dekko-wallpaper", self.box.pushed)

    def test_a_theme_that_does_not_exist(self):
        home = self.home({**CONFIG, "theme": "pink"})
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("tokyo-night", home.said)

    def test_the_browser_is_not_waited_for(self):
        """Without a desktop of its own way, xdg-open ends when the browser does, and the settings page would never answer."""
        with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ, {"PATH": f"{folder}:/usr/bin:/bin"}):
            browser, asked = Path(folder) / "xdg-open", Path(folder) / "asked"
            browser.write_text(f'#!/bin/sh\necho "$1" > "{asked}"\nexec sleep 3\n')
            browser.chmod(0o755)
            start = time.monotonic()
            linux.open("http://127.0.0.1:1/")
            self.assertLess(time.monotonic() - start, 1)
            self.assertTrue(until(lambda: asked.exists() and asked.read_text() == "http://127.0.0.1:1/\n"))

    def test_the_language_and_the_clock_of_this_computer(self):
        with tempfile.TemporaryDirectory() as folder:
            program = Path(folder) / "locale"
            def told(clock, complains="", **said):      # no shell script: bash itself complains about a language that is not installed, and Apple's Python ends at once with en_IN unless it is told utf8
                program.write_text(f"#!{sys.executable} -Xutf8\nimport sys\nsys.argv[1:] == ['t_fmt'] and print({clock!r})\nsys.stderr.write({complains!r})\n")
                program.chmod(0o755)
                with mock.patch.dict(os.environ, {"PATH": f"{folder}:/usr/bin:/bin", **said}, clear=True):
                    return linux.ways()
            self.assertEqual(told("%r", LANG="en_US.UTF-8"), ("en-US", False))
            self.assertEqual(told("%I:%M:%S  %p", LANG="en_IN"), ("en-IN", False))
            self.assertEqual(told("%T", LANG="en_US.UTF-8", LC_TIME="de_DE.UTF-8"), ("en-US", True))
            self.assertEqual(told("%T", LANG="de_DE.UTF-8", LC_MESSAGES="en_GB.UTF-8"), ("en-GB", True))
            self.assertEqual(told("%T", LANG="en_IN.UTF-8", LC_ALL="pt_BR.UTF-8"), ("pt-BR", True))
            self.assertEqual(told("%T", LANG="ca_ES.UTF-8@valencia"), ("ca-ES", True))
            for plain in ({}, {"LANG": "C.UTF-8"}, {"LANG": "POSIX"}):      # a computer nobody has told anything
                self.assertEqual(told("%H:%M:%S", **plain), (None, None))
            self.assertEqual(told("%T", "Cannot set LC_ALL", LANG="en_US.UTF-8"), ("en-US", None), "that language is not installed")
            program.unlink()
            with mock.patch.dict(os.environ, {"PATH": folder, "LANG": "pt_BR.UTF-8"}, clear=True):
                self.assertEqual(linux.ways(), ("pt-BR", None))

    def test_the_first_page_looks_at_every_usual_app(self):
        there = [mock.Mock(id=id, is_shown=lambda: True) for id in ("gimp", "steam", "org.gnome.Calculator", "LocalSend", "mpv")]
        for app, name in zip(there, ("GIMP", "Steam", "Calculator", "LocalSend", "mpv")):
            app.name = name
        with mock.patch.object(linux.apps, "everything", return_value=there), mock.patch.object(linux.apps, "browser", return_value=None), \
                mock.patch.object(linux.apps, "terminal", return_value=None), mock.patch.object(linux.apps, "output", return_value=None):
            self.assertEqual([item["name"] for item in linux.first_config()["shortcuts"]["grid"]], ["mpv", "GIMP", "Steam", "Calculator", "LocalSend"])

    def test_a_fresh_desktop_gets_a_page_that_is_not_half_empty(self):
        """What Fedora 45 brings along with KDE, and with GNOME. What people chose themselves comes first, and then nothing is added."""
        def grid(*ids):
            there = [mock.Mock(id=id, is_shown=lambda: True) for id in ids]
            for app in there:
                app.name = app.id
            with mock.patch.object(linux.apps, "everything", return_value=there), mock.patch.object(linux.apps, "browser", return_value=None), \
                    mock.patch.object(linux.apps, "terminal", return_value=None), mock.patch.object(linux.apps, "output", return_value=None):
                return [item["name"] for item in linux.first_config()["shortcuts"]["grid"]]
        kde = ("org.kde.kmail2", "org.kde.korganizer", "org.kde.kwrite", "org.kde.gwenview", "libreoffice-writer", "libreoffice-calc", "org.kde.kcalc", "org.kde.elisa", "org.kde.okular", "org.kde.discover", "systemsettings", "org.kde.kmines")
        self.assertEqual(grid(*kde), ["Mail", "Calendar", "Text Editor", "Photos", "Writer", "Calculator", "Calc", "Music"])
        self.assertEqual(grid("org.gnome.Calendar", "org.gnome.TextEditor", "org.gnome.Loupe", "org.gnome.Calculator", "org.gnome.Papers", "org.gnome.Software", "org.gnome.Settings"),
                         ["Calendar", "Text Editor", "Photos", "Calculator", "Documents", "Software", "Settings"])
        own = ("thunderbird", "code", "spotify", "discord", "org.telegram.desktop", "signal", "vlc", "steam")
        self.assertEqual(len(grid(*own, *kde[7:])), 8, "eight are enough")

    def test_the_terminal_where_nothing_says_which(self):
        """Mint, Xubuntu and others have no xdg-terminal-exec. Debian and what comes from it have a name for the one to use."""
        with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ, {"PATH": folder, "XDG_DATA_HOME": folder, "XDG_DATA_DIRS": folder}):
            (Path(folder) / "applications").mkdir()
            self.assertEqual(apps._in_terminal(["top"], "dekko.top"), ["top"], "there is none")
            for name in ("xterm", "xfce4-terminal", "mate-terminal", "gnome-terminal"):
                (Path(folder) / name).symlink_to("/bin/echo")
                (Path(folder) / "applications" / f"org.{name}.desktop").write_text(f"[Desktop Entry]\nName={name}\nExec={name}\nCategories=TerminalEmulator;\n")
                (Path(folder) / "applications" / f"a.{name}.desktop").write_text(f"[Desktop Entry]\nName={name}\nExec={name} --preferences\nNoDisplay=true\n")
            (Path(folder) / "sh").symlink_to("/bin/sh")
            self.assertEqual(apps._in_terminal(["top"], "dekko.top"), ["gnome-terminal", "--", "top"])
            wrapper = Path(folder) / "xfce4-terminal.wrapper"
            wrapper.write_text("#!/bin/sh\n")
            wrapper.chmod(0o755)
            (Path(folder) / "x-terminal-emulator").symlink_to(wrapper)
            self.assertEqual(apps._in_terminal(["top", "-d", "2"], "dekko.top"), ["xfce4-terminal", "-x", "top", "-d", "2"])
            self.assertEqual(linux.first_config()["shortcuts"]["dock"], [{"name": "Terminal", "app": "xfce4-terminal"}], "not the page of its settings")
            with mock.patch.object(apps, "output", lambda words: "com.example.BlackBox.desktop\n" if words == ["xdg-terminal-exec", "--print-id"] else None):
                self.assertEqual(apps._in_terminal(["top"], "dekko.top"), ["xdg-terminal-exec", "--app-id=dekko.top", "--", "top"], "one that Dekko does not know was chosen, and not Debian's")
            (Path(folder) / "applications" / "org.xfce4-terminal.desktop").write_text("[Desktop Entry]\nName=Hides\nExec=xfce4-terminal\nCategories=TerminalEmulator;\nOnlyShowIn=XFCE;\n")
            self.assertEqual(linux.first_config()["shortcuts"]["dock"], [{"name": "Terminal", "app": "gnome-terminal"}])
            for desktop, setting in (("X-Cinnamon", "org.cinnamon.desktop.default-applications.terminal"), ("MATE", "org.mate.applications-terminal")):
                said = {("gsettings", "get", setting, "exec"): "'xfce4-terminal'\n"}
                with mock.patch.dict(os.environ, {"XDG_CURRENT_DESKTOP": desktop}), mock.patch.object(apps, "output", lambda words, said=said: said.get(tuple(words))):
                    self.assertEqual(linux.first_config()["shortcuts"]["dock"], [{"name": "Terminal", "app": "org.xfce4-terminal"}], "the desktop's own choice, also when its menu hides it, as Mint's does")
                    self.assertEqual(apps._in_terminal(["top"], "dekko.top"), ["xfce4-terminal", "-x", "top"])


class OnKDE(OnLinux):
    def setUp(self):
        super().setUp()
        self.computer = self.installed()
        self.screen = FakeKWin(self.computer.runtime)
        self.addCleanup(self.screen.close)
        self.screen.windows = [["{1}", "org.kde.konsole", "~"], ["{2}", "org.example.editor", "Letter"], ["{3}", "chrome-example.com__reader-Default", "Reader"]]

    def test_a_tap_shows_the_window_and_a_second_one_what_was_there_before(self):
        self.assertEqual(self.computer.helper("open", "editor"), 0, self.computer.said)
        self.assertEqual(self.screen.asked, ["show {2}"])
        self.computer.helper("open", "editor")
        self.assertEqual(self.screen.asked, ["show {2}", "show {1}"])
        self.assertNotIn("editor --new", self.computer.called())
        self.computer.helper("close", "reader")
        self.assertEqual([window[0] for window in self.screen.windows], ["{1}", "{2}"])
        self.computer.helper("open", "reader")
        self.assertTrue(self.computer.ran("chromium --app=https://example.com/reader"), self.computer.said)
        self.assertEqual((self.screen.scripts, [file.name for file in self.computer.runtime.glob("*.js")]), ({}, []), "nothing stays behind")

    def test_a_small_window_is_not_what_was_there_before(self):
        self.screen.windows.insert(0, self.screen.windows.pop(1))
        self.screen.small.add("{1}")
        self.computer.helper("open", "editor")
        self.assertEqual(self.screen.asked, ["show {3}"])

    def test_do_not_disturb_is_plasmas_own(self):
        self.computer.desktop = "KDE"
        self.computer.called()
        for on in (True, False):
            self.assertEqual(self.computer.helper("dnd"), 0, self.computer.said)
            self.assertEqual((self.screen.silent, self.pushed("dnd")), (on, {"on": on}))
        self.assertFalse([line for line in self.computer.called() if line.startswith("makoctl")], "another program for notifications may be installed, but Plasma shows them")

    def test_the_shell_is_not_there_yet(self):
        self.computer.desktop, self.screen.silent = "KDE", None
        self.assertEqual(self.computer.helper("dnd"), 0, self.computer.said)
        self.assertIsNone(self.pushed("dnd"), "nothing is said about what nobody knows")

    def test_the_dots_follow(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        watcher = subprocess.Popen([str(self.computer.share / "bin/dekko-linux"), "watch"], env=self.computer.env(), stderr=subprocess.PIPE, text=True)
        try:
            self.assertTrue(until(lambda: self.pushed("running") == ["editor", "reader"]), self.pushed("running"))
            del self.screen.windows[2]
            self.screen.changed()
            self.assertTrue(until(lambda: self.pushed("running") == ["editor"]), self.pushed("running"))
            self.assertTrue(until(lambda: self.screen.answers), "the window manager is not left waiting")
            before, self.screen.windows = self.screen.windows, []
            self.screen.changed(sender=":1.66")      # another program on the bus has no say
            time.sleep(.5)
            self.assertEqual(self.pushed("running"), ["editor"])
            self.screen.windows = before
        finally:
            watcher.terminate()
            watcher.communicate()

    def test_a_desktop_that_tells_nothing(self):
        self.screen.runs = False      # there is a bus on every desktop
        self.assertEqual(self.computer.helper("open", "editor"), 0, self.computer.said)
        self.assertTrue(self.computer.ran("editor --new"))


class OnGnome(OnLinux):
    def setUp(self):
        super().setUp()
        self.computer = self.installed()
        self.screen = FakeGnome(self.computer.runtime)
        self.addCleanup(self.screen.close)
        self.screen.windows = [[31, "org.gnome.Ptyxis", "~"], [32, "org.example.editor", "Letter"], [33, "chrome-example.com__reader-Default", "Reader"]]

    def watch(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        watcher = subprocess.Popen([str(self.computer.share / "bin/dekko-linux"), "watch"], env=self.computer.env(), stderr=subprocess.PIPE, text=True)
        self.addCleanup(watcher.communicate)
        self.addCleanup(watcher.terminate)

    def test_a_tap_shows_the_window_and_a_second_one_what_was_there_before(self):
        self.assertEqual(self.computer.helper("open", "editor"), 0, self.computer.said)
        self.computer.helper("open", "editor")
        self.computer.helper("close", "reader")
        self.assertEqual(self.screen.asked, ["Activate 32", "Activate 31", "Close 33"])
        self.assertFalse(self.screen.overview, "the window is not left behind the overview")
        self.assertNotIn("editor --new", self.computer.called())
        self.computer.helper("open", "reader")
        self.assertTrue(self.computer.ran("chromium --app=https://example.com/reader"), self.computer.said)

    def test_a_small_window_is_not_what_was_there_before(self):
        self.screen.windows.insert(0, self.screen.windows.pop(1))
        self.screen.small.add(31)
        self.computer.helper("open", "editor")
        self.assertEqual(self.screen.asked, ["Activate 33"])

    def test_the_dots_follow_and_stay_while_the_screen_is_locked(self):
        self.watch()
        self.assertTrue(until(lambda: self.pushed("running") == ["editor", "reader"]), self.pushed("running"))
        del self.screen.windows[2]
        self.screen.changed()
        self.assertTrue(until(lambda: self.pushed("running") == ["editor"]), self.pushed("running"))
        self.screen.lock(True)      # GNOME puts extensions away for that long
        time.sleep(.6)
        self.assertEqual(self.pushed("running"), ["editor"])
        self.screen.windows.clear()
        self.screen.lock(False)
        self.assertTrue(until(lambda: self.pushed("running") == []), self.pushed("running"))
        self.assertEqual(sum("Introspect" in rule for rules in self.screen.rules.values() for rule in rules), 1, "it has never let go of the desktop")

    def test_without_the_extension_it_still_opens_apps(self):
        self.screen.extension = False
        self.assertEqual(self.computer.helper("open", "editor"), 0, self.computer.said)
        self.assertTrue(self.computer.ran("editor --new"))

    def test_what_opens_does_not_stay_small_in_the_overview(self):
        """GNOME shows it after every login, and a new window is one more small one in there."""
        self.screen.windows = []
        for self.computer.desktop, self.screen.extension in (("ubuntu:GNOME", True), ("GNOME", False)):
            for words, line in ((("open", "editor"), "editor --new"), (("open", "reader"), "chromium --app=https://example.com/reader")):
                self.screen.overview = True
                self.computer.called()
                self.computer.helper(*words)
                self.assertTrue(self.computer.ran(line), self.computer.said)
                self.assertFalse(self.screen.overview, words)
        self.computer.desktop, self.screen.overview = "KDE", True
        self.computer.helper("open", "editor")
        self.assertTrue(self.screen.overview, "nobody else is asked for it")

    def test_the_phone_rests_without_the_extension_and_after_a_new_start(self):
        self.screen.extension = False
        self.screen.long_away = (600_000,)      # `standby.whenAway`, ten minutes
        home = self.computer
        with mock.patch.dict(os.environ, {"DBUS_SESSION_BUS_ADDRESS": f"unix:path={home.runtime}/bus"}):
            watcher = mock.Mock(waits={"away": 600})
            listens = ears.Ears(watcher)
            self.addCleanup(listens.selector.close)
            with mock.patch.object(ears.desktop, "find", return_value=None), mock.patch.object(ears, "get_ready"):
                listens.look()
                self.assertEqual((listens.desktop, listens.quiet()), (None, {"away": True}))
                self.screen.starts_again()
                self.assertTrue(until(lambda: listens.wait(.01) or listens.idle is None))
                listens.look()
                self.assertEqual((listens.quiet(), len(self.screen.watches)), ({"away": True}, 2), "asked again, and asked who is back")
        with mock.patch.dict(os.environ, {"DBUS_SESSION_BUS_ADDRESS": "unix:path=/none", "XDG_CURRENT_DESKTOP": "GNOME"}), self.assertRaises(OSError):
            idle.watch({"away": 600})

    def test_the_installer_says_what_is_missing(self):
        def hints(desktop, found):
            with mock.patch.dict(os.environ, {"XDG_CURRENT_DESKTOP": desktop}), mock.patch.object(linux.desktop, "find", return_value=found), \
                    mock.patch.object(linux, "systemctl", return_value=mock.Mock(returncode=0)), mock.patch.object(linux.shutil, "which", return_value="/bin/true"):
                return [hint for hint in linux.check({"recorder": {"enabled": False}}) if "GNOME" in hint]
        self.assertIn("InstallRemoteExtension window-calls@domandoman.xyz", hints("ubuntu:GNOME", None)[0])
        self.assertEqual(hints("ubuntu:GNOME", self.screen), [])
        self.assertEqual(hints("XFCE", None), [])

    def test_says_what_presses_keys(self):
        def need(wayland, desktop, *there):
            with mock.patch.dict(os.environ, {"WAYLAND_DISPLAY": wayland, "XDG_CURRENT_DESKTOP": desktop}), mock.patch.object(linux.shutil, "which", lambda name: name in there or None):
                return linux.keys_need()
        self.assertIsNone(need("", "XFCE", "xdotool"))
        self.assertIsNone(need("wayland-1", "Hyprland", "wtype"))
        self.assertIsNone(need("wayland-1", "sway", "ydotool"))
        self.assertIn("with xdotool.", need("", "XFCE", "wtype"))
        self.assertIn("with wtype or ydotool.", need("wayland-1", "Hyprland", "xdotool"))
        for desktop in ("ubuntu:GNOME", "KDE"):      # they refuse wtype
            self.assertIn("with ydotool.", need("wayland-1", desktop, "wtype", "xdotool"))

    def test_says_who_is_there(self):
        def ask():
            with mock.patch.dict(os.environ, {"DBUS_SESSION_BUS_ADDRESS": f"unix:path={self.computer.runtime}/bus"}):
                asks = idle.watch({"away": 600, "dark": 1800})
            self.addCleanup(asks.close)
            return asks
        asks = ask()
        self.assertIsInstance(asks, idle.GnomeIdle)
        self.assertEqual(asks.now, {"away": False, "dark": False})

        def after(seconds, now):
            self.screen.fire(seconds)
            return until(lambda: select.select([asks], [], [], .01)[0] and asks.read()) and asks.now == now
        self.assertTrue(after(600, {"away": True, "dark": False}), asks.now)
        self.assertTrue(after(1800, {"away": True, "dark": True}), asks.now)
        self.assertTrue(after(0, {"away": False, "dark": False}), asks.now)
        self.assertTrue(after(600, {"away": True, "dark": False}), asks.now)
        self.screen.long_away = (600_000,)
        self.assertEqual(ask().now, {"away": True, "dark": False}, "nobody was there for long before the question")


class OnX11(OnLinux):
    """Cinnamon, MATE, Xfce and every other desktop whose windows an X server keeps."""

    def setUp(self):
        super().setUp()
        self.computer = self.installed()
        self.screen = FakeX(self.computer.runtime)
        self.addCleanup(self.screen.close)
        self.computer.desktop, self.computer.more = "XFCE", self.screen.env()
        self.screen.windows = [[31, ("xterm", "XTerm"), "~"], [32, ("editor", "org.example.Editor"), "Letter"], [33, ("example.com__reader", "Chromium"), "Reader"]]

    def test_a_website_and_the_browser_it_is_shown_by(self):
        """As Chromium names them on X11: it leaves out the browser, and an underscore at the end."""
        for (name, kind), url, fits in ((("web.example.com", "Chromium"), "https://web.example.com/", True), (("web.example.com", "Chromium"), "https://example.com/", False),
                                        (("example.com__reader", "Brave-browser"), "https://example.com/reader/", True), (("example.com__reader", "Brave-browser"), "https://example.com/", False),
                                        (("localhost", "Google-chrome"), "http://localhost:3000", True), (("chromium", "Chromium"), "https://example.com/", False),
                                        (("google-chrome (/tmp/other)", "Google-chrome"), "https://example.com/", False)):
            shown = desktop._kind(name, kind)
            self.assertIs(apps.site_owns({"url": url, "match": None}, shown), fits, shown)
            self.assertIs(apps.find(str(self.computer.path / ".local/share/applications/chromium.desktop")).owns(shown), name == "chromium", shown)
        self.assertEqual(desktop._kind("main.py", "Notes"), "Notes", "a dot alone makes no website")

    def find(self, **more):
        with mock.patch.dict(os.environ, {**self.screen.env(), "DBUS_SESSION_BUS_ADDRESS": f"unix:path={self.computer.runtime}/none", **more}), mock.patch.object(desktop, "RUNTIME", self.computer.runtime):
            return desktop.find()

    def test_a_tap_shows_the_window_and_a_second_one_what_was_there_before(self):
        self.assertEqual(self.computer.helper("open", "editor"), 0, self.computer.said)
        self.computer.helper("open", "editor")
        self.computer.helper("close", "reader")
        self.assertEqual(self.screen.asked, ["_NET_ACTIVE_WINDOW 32", "_NET_ACTIVE_WINDOW 31", "_NET_CLOSE_WINDOW 33"])
        self.assertNotIn("editor --new", self.computer.called())
        self.computer.helper("open", "reader")
        self.assertTrue(self.computer.ran("chromium --app=https://example.com/reader"), self.computer.said)

    def test_a_small_window_is_not_what_was_there_before(self):
        self.screen.windows.insert(0, self.screen.windows.pop(1))
        self.screen.small.add(31)
        self.computer.helper("open", "editor")
        self.assertEqual(self.screen.asked, ["_NET_ACTIVE_WINDOW 33"])

    def test_what_it_sees(self):
        self.screen.windows += [[34, ("panel", "Panel"), "Panel"], [35, ("crx_abc", "Chromium"), "An app of the browser"], [36, ("editor", "org.example.Editor"), "Save as"]]
        self.screen.types = {32: "_NET_WM_WINDOW_TYPE_NORMAL", 34: "_NET_WM_WINDOW_TYPE_DOCK", 36: "_NET_WM_WINDOW_TYPE_DIALOG"}
        screen = self.find()
        self.assertIsInstance(screen, desktop.X11)
        self.assertEqual(screen.windows(), [
            desktop.Window(31, "XTerm", "~", 0, True, 4321), desktop.Window(32, "org.example.Editor", "Letter", 1, False, 4321), desktop.Window(33, "Chromium-example.com__reader-Default", "Reader", 2, False, 4321),
            desktop.Window(35, "crx_abc", "An app of the browser", 3, False, 4321), desktop.Window(36, "org.example.Editor", "Save as", 4, False, 4321)])
        self.assertFalse(screen.is_dark())
        self.screen.dark = True
        self.assertTrue(screen.is_dark())
        for self.screen.saver, locked in ((None, None), ("BLANK", None), ("LOCK", True), ("AUTH", True), ("BLANK", None)):      # xscreensaver's, nobody else writes it there. AUTH: it asks for the password
            self.assertIs(screen.is_locked(), locked, self.screen.saver)

    def test_a_window_xfce_has_in_one_of_its_lists_only(self):
        self.screen.forgotten = {31}
        self.assertEqual([(window.id, window.front) for window in self.find().windows()], [(31, True), (32, False), (33, False)])
        self.screen.windows = self.screen.windows[:1]
        self.assertEqual([window.id for window in self.find().windows()], [31])

    def test_gnome_on_x11_needs_no_extension(self):
        shell = FakeGnome(self.computer.runtime, extension=False)
        self.addCleanup(shell.close)
        self.computer.helper("open", "editor")
        self.assertEqual((self.screen.asked, shell.overview), (["_NET_ACTIVE_WINDOW 32"], True), "on any other desktop nobody is asked for it")
        self.computer.desktop = "ubuntu:GNOME"
        self.computer.helper("open", "reader")
        self.assertEqual((self.screen.asked, shell.overview), (["_NET_ACTIVE_WINDOW 32", "_NET_ACTIVE_WINDOW 33"], False), "the window is not left behind the overview")

    def test_a_window_that_closes_in_that_moment(self):
        real = self.screen.property
        self.screen.property = lambda window, atom: "error" if window == 32 else real(window, atom)
        self.assertEqual([window.id for window in self.find().windows()], [31, 33])

    def test_the_dots_follow(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        watcher = subprocess.Popen([str(self.computer.share / "bin/dekko-linux"), "watch"], env=self.computer.env(), stderr=subprocess.PIPE, text=True)
        self.addCleanup(watcher.communicate)
        self.addCleanup(watcher.terminate)
        self.assertTrue(until(lambda: self.pushed("running") == ["editor", "reader"]), self.pushed("running"))
        del self.screen.windows[2]
        self.screen.changed("_NET_WORKAREA")
        time.sleep(.5)
        self.assertEqual(self.pushed("running"), ["editor", "reader"], "nothing is asked for what is none of ours")
        self.screen.changed()
        self.assertTrue(until(lambda: self.pushed("running") == ["editor"]), self.pushed("running"))

    def test_after_a_new_login_it_asks_the_new_screen(self):
        """Out and in again within ten seconds, and systemd lets the watcher run on. The new session has another key, and may be another desktop."""
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        session, folder = self.computer.path / "session", self.computer.runtime / "new"
        folder.mkdir()
        watcher = subprocess.Popen([str(self.computer.share / "bin/dekko-linux"), "watch"], env={**self.computer.env(), "DEKKO_TEST_SESSION": str(session)}, stderr=subprocess.PIPE, text=True)
        self.addCleanup(watcher.communicate)
        self.addCleanup(watcher.terminate)
        self.assertTrue(until(lambda: self.pushed("running") == ["editor", "reader"]), self.pushed("running"))
        new = FakeX(folder)
        self.addCleanup(new.close)
        new.windows = [[32, ("editor", "org.example.Editor"), "Letter"]]
        session.write_text("".join(f"{name}={value}\n" for name, value in new.env().items()))
        for link in self.screen.links:
            link.shutdown(socket.SHUT_RDWR)
        self.screen.close()
        self.assertTrue(until(lambda: self.pushed("running") == ["editor"], 15), self.pushed("running"))      # it looks every ten seconds

    def test_i3_says_nothing_about_the_program_of_a_window(self):
        tree = {"id": 1, "focus": [2], "nodes": [{"id": 2, "window": 32, "name": "Letter", "focused": True, "nodes": [], "window_properties": {"class": "org.example.Editor", "instance": "editor"}},
                                                 {"id": 3, "window": 33, "name": "Reader", "nodes": [], "window_properties": {"class": "Chromium", "instance": "example.com__reader"}},
                                                 {"id": 4, "window": None, "nodes": [], "name": "an empty place"}]}
        i3 = desktop.Sway.__new__(desktop.Sway)
        i3.display = None
        with mock.patch.dict(os.environ, self.screen.env()), mock.patch.object(i3, "ask", return_value=tree, create=True):
            self.assertEqual(i3.windows(), [desktop.Window(2, "org.example.Editor", "Letter", 0, True, 4321), desktop.Window(3, "Chromium-example.com__reader-Default", "Reader", 1, False, 4321)])
            i3.display, os.environ["DISPLAY"] = None, ""
            self.assertEqual([window.process for window in i3.windows()], [0, 0])

    def test_only_where_x11_keeps_the_windows(self):
        self.assertIsInstance(self.find(), desktop.X11)
        self.assertIsNone(self.find(WAYLAND_DISPLAY="wayland-0", XDG_SESSION_TYPE="wayland"), "there the server knows of old programs only")
        self.assertIsInstance(self.find(WAYLAND_DISPLAY="wayland-0"), desktop.X11, "left there by the session before")
        self.screen.extensions = ("SYNC", "XWAYLAND")
        self.assertIsNone(self.find())
        self.screen.extensions, self.screen.manager = ("SYNC",), False
        self.assertIsNone(self.find(), "at login the server is there before the desktop")
        for display in ("", "far.example.com:0", "localhost:10.0", str(self.computer.runtime / "nobody")):
            self.assertIsNone(self.find(DISPLAY=display), display)

    def test_a_server_that_wants_a_cookie(self):
        self.screen.cookie = b"0123456789abcdef"
        self.assertIsNone(self.find())
        self.screen.write_cookies(b"of a session before", self.screen.cookie)
        self.assertIsInstance(self.find(), desktop.X11)

    def test_says_who_is_there(self):
        with mock.patch.dict(os.environ, {**self.screen.env(), "DBUS_SESSION_BUS_ADDRESS": f"unix:path={self.computer.runtime}/none", "XDG_CURRENT_DESKTOP": "XFCE"}), mock.patch.object(idle, "RUNTIME", self.computer.runtime):
            asks = idle.watch({"away": 600, "dark": 1800})
            self.addCleanup(asks.close)
            self.assertEqual(asks.now, {"away": False, "dark": False})

            def after(seconds, **now):
                self.screen.touched(seconds)
                return until(lambda: select.select([asks], [], [], .01)[0] and asks.read()) and asks.now == now
            for _ in range(2):
                self.assertTrue(after(601, away=True, dark=False), asks.now)
                self.assertTrue(after(1801, away=True, dark=True), asks.now)
                self.assertTrue(until(lambda: all(alarm[3] for alarm in self.screen.alarms.values())), "each is set anew")
                self.screen.touched(0)
                self.assertTrue(until(lambda: select.select([asks], [], [], .01)[0] and asks.read() and not any(asks.now.values())), asks.now)
            self.screen.idle = 700_000
            later = idle.watch({"away": 600, "dark": 1800})
            self.addCleanup(later.close)
            self.assertEqual(later.now, {"away": True, "dark": False}, "nobody was there for long before the question")
            self.screen.links[-1].shutdown(socket.SHUT_RDWR)
            with self.assertRaises(OSError):
                later.read()
            self.screen.extensions = ()
            with self.assertRaises(OSError):
                idle.watch({"away": 600})


class ScreenSavers(unittest.TestCase):
    """Cinnamon, MATE and Xfce do not tell logind that they are locked. Their screen savers say so on the message bus."""

    class Bus(FakeBus):
        saver, active = "org.cinnamon.ScreenSaver", False

        def asks(self, link, name, message):
            member, values = message.fields[bus.MEMBER], message.values
            if member == "GetActive":
                assert message.fields[bus.TO] == message.fields[bus.INTERFACE] == self.saver and message.fields[bus.PATH] == "/" + self.saver.replace(".", "/")
                return self.answer(link, message, self.active)
            self.answer(link, message, *{"Hello": [name], "NameHasOwner": [values[:1] == [self.saver]]}[member], by=bus.BUS)

    def test_a_lock_logind_hears_nothing_of(self):
        folder = tempfile.TemporaryDirectory(dir="/tmp")
        self.addCleanup(folder.cleanup)
        screen = self.Bus(Path(folder.name))
        self.addCleanup(mock.patch.stopall)
        mock.patch.dict(os.environ, {"DBUS_SESSION_BUS_ADDRESS": f"unix:path={folder.name}/bus"}).start()
        asked = mock.patch.object(system, "output", return_value="no").start()
        mock.patch.object(system, "is_running", return_value=False).start()
        for saver in ("org.cinnamon.ScreenSaver", "org.mate.ScreenSaver", "org.xfce.ScreenSaver"):
            screen.saver = saver
            for screen.active in (False, True, False):
                self.assertIs(system.is_locked(None), screen.active, saver)
        self.assertEqual((asked.mock_calls, len(screen.links)), ([], 1), "asked every two seconds: no program is started for it, and one connection is enough")
        screen.saver = "none"
        self.assertIs(system.is_locked(None), False)
        asked.return_value = "yes"
        self.assertIs(system.is_locked(None), True, "logind, on any other desktop")
        screen.close()
        self.assertIs(system.is_locked(None), True, "a bus that has gone")
        self.assertIs(system.is_locked(mock.Mock(is_locked=lambda: False)), False, "a window manager that knows comes first")


class Taps(OnLinux):
    def setUp(self):
        super().setUp()
        self.computer = self.installed()
        self.screen = self.show()

    def show(self, lua=True):
        screen = FakeHyprland(self.computer.runtime, lua)
        self.addCleanup(screen.close)
        return screen

    def test_opens_an_app_and_shows_it_when_it_runs(self):
        self.assertEqual(self.computer.helper("open", "editor"), 0, self.computer.said)
        self.assertTrue(self.computer.ran("editor --new"))
        self.screen.windows = [["0x1", "firefox", "News"], ["0x2", "org.example.editor", "Letter"]]
        self.computer.called()
        self.computer.helper("open", "editor")
        self.assertEqual(self.screen.asked, ['hl.dsp.focus({ window = "address:0x2" })'])
        self.computer.helper("open", "editor")      # in front already: what was there before comes back
        self.assertEqual(self.screen.windows[0][0], "0x1")
        self.assertNotIn("editor --new", self.computer.called())

    def test_a_notification_brings_its_app_up(self):
        editor, chromium = (str(notices.number(SimpleNamespace(id=id))) for id in ("org.example.Editor", "chromium"))
        self.assertNotIn("dekko-notice", [item["id"] for item in self.box.settings["shortcuts"]])
        self.assertEqual(self.computer.helper("notice", editor), 1, "they are off")
        self.computer.write_config({"phonebox": self.box.address, **CHOSEN, "notifications": {"enabled": True, "apps": ["editor"]}})
        self.assertEqual(self.computer.dekko("install"), 0, self.computer.said)
        self.assertIn("dekko-notice", [item["id"] for item in self.box.settings["shortcuts"]])
        self.assertEqual(self.computer.helper("notice", editor), 0, self.computer.said)
        self.assertTrue(self.computer.ran("editor --new"))
        self.screen.windows = [["0x1", "firefox", "News"], ["0x2", "org.example.editor", "Letter"]]
        self.computer.called()
        for _ in range(2):
            self.computer.helper("notice", editor)
        self.assertEqual(self.screen.asked, ['hl.dsp.focus({ window = "address:0x2" })'] * 2, "it stays in front: only a second tap on a tile goes back")
        for wrong in (chromium, "1", "0", "x", ""):
            self.assertEqual(self.computer.helper("notice", wrong), 1, wrong)
        self.assertEqual({line.split()[0] for line in self.computer.called()}, {"systemctl"}, "nothing was opened")      # it is asked where things are

    def test_a_config_from_before_lua(self):
        self.screen.lua = False
        self.screen.windows = [["0x1", "firefox", "News"], ["0x2", "editor", "Letter"]]
        self.computer.helper("open", "editor")
        self.computer.helper("close", "editor")
        self.assertEqual(self.screen.asked, ["focuswindow address:0x2", "closewindow address:0x2"])

    def test_websites_have_a_window_of_their_own(self):
        self.computer.helper("open", "reader")
        self.assertTrue(self.computer.ran("chromium --app=https://example.com/reader"), self.computer.said)
        self.screen.windows = [["0x1", "chrome-example.com__reader-Default", "Reader"], ["0x2", "chrome-example.com__other-Default", "Other"]]
        self.computer.helper("close", "reader")
        self.assertEqual([window[0] for window in self.screen.windows], ["0x2"])

    def test_an_app_for_the_terminal_gets_a_window_it_is_known_by(self):
        self.computer.helper("open", "top")
        self.assertTrue(self.computer.ran("foot --app-id=dekko.top top"))

    def test_sound(self):
        self.assertEqual(self.computer.helper("refresh"), 0, self.computer.said)
        shown = self.pushed("outputs")
        self.assertEqual([(item["name"], item["kind"], item["on"]) for item in shown], [("Speaker", "laptop", True), ("Studio Buds", "headphones", False)])
        self.computer.called()
        self.computer.helper("output", str(shown[1]["n"]))
        calls = self.computer.called()
        self.assertIn("pactl move-sink-input 7 bluez_output.1", calls)
        self.assertNotIn("pactl move-sink-input 8 bluez_output.1", calls)      # belongs to a filter
        self.assertEqual([item["on"] for item in self.pushed("outputs")], [False, True])
        self.computer.helper("volume", "140")
        self.assertIn("pactl set-sink-volume @DEFAULT_SINK@ 100%", self.computer.called())

    def test_a_tap_mutes_every_microphone_in_use(self):
        self.computer.write_state(sources=SOURCES, recorders=RECORDERS)
        muted = lambda: [source["name"] for source in json.loads(self.computer.state.read_text())["sources"] if source["mute"]]      # noqa: E731
        self.assertEqual(self.computer.helper("microphone"), 0, self.computer.said)
        self.assertEqual(muted(), ["usb"])      # not the one nobody uses
        self.computer.helper("microphone")
        self.assertEqual(muted(), [])
        kept = self.computer.share / "state/muted-microphones.json"
        self.assertFalse(kept.exists())
        self.computer.helper("microphone")
        self.computer.write_state(sources=[source for source in SOURCES if source["name"] != "usb"], recorders=[])      # pulled out while it was muted
        self.computer.helper("unmute")
        self.assertEqual(json.loads(kept.read_text()), ["usb"])
        self.computer.write_state(sources=[{**source, "mute": source["name"] == "usb"} for source in SOURCES])
        self.computer.helper("unmute")
        self.assertEqual((muted(), kept.exists()), ([], False), "it gets its sound back when it returns")

    def test_uninstall_gives_the_sound_back(self):
        self.computer.write_state(sources=SOURCES, recorders=RECORDERS)
        self.computer.helper("microphone")
        self.computer.dekko("uninstall")
        self.assertIn("pactl set-source-mute usb 0", self.computer.called())

    def test_the_lock_is_the_one_the_desktop_has_in_its_menu(self):
        """What it starts there is the desktop's business: on Xfce and LXQt people choose it, and not each listens to logind."""
        for self.computer.desktop, line in (("X-Cinnamon", "cinnamon-screensaver-command --lock"), ("MATE", "mate-screensaver-command --lock"), ("XFCE", "xflock4"), ("LXQt", "lxqt-leave --lockscreen")):
            with self.subTest(self.computer.desktop):
                self.computer.called()
                self.computer.helper("lock")
                self.assertTrue(until(lambda: "loginctl lock-session 2" in self.computer.log.read_text().splitlines()[self.computer.seen:]), "where it is not installed")
                tool = self.computer.bin / line.split()[0]
                tool.symlink_to(ROOT / "tests/fakes/linux/tool.py")
                self.computer.called()
                self.computer.helper("lock")
                self.assertTrue(self.computer.ran(line))
                time.sleep(.3)
                self.assertNotIn("loginctl lock-session 2", self.computer.called(), "once is enough")
                tool.unlink()
                tool.write_text("#!/bin/sh\nexit 1\n")
                tool.chmod(0o755)
                self.computer.helper("lock")
                self.assertTrue(until(lambda: "loginctl lock-session 2" in self.computer.log.read_text().splitlines()[self.computer.seen:]), "MATE's says so when nothing of it runs")

    def test_buttons(self):
        self.computer.helper("dnd")
        self.assertEqual(self.pushed("dnd"), {"on": True})
        self.computer.helper("dnd")
        self.assertEqual(self.pushed("dnd"), {"on": False})
        self.computer.helper("lock")
        self.assertTrue(self.computer.ran("hyprlock"))
        self.computer.helper("page", "standby")
        self.assertEqual(self.pushed("go")["to"], "standby")
        self.assertIs(self.pushed("go").get("turn"), True, "no page of Dekko's is known to be on screen")
        self.assertIn(("POST", "/api/goto/dekko-shortcuts?countdown=0"), self.box.asked, "at once, without the three seconds PhoneBox counts down otherwise")
        self.box.asked.clear()
        self.computer.helper("shown", "41")      # Music before, Tasks now
        self.assertEqual(self.pushed("page"), 41)
        self.computer.helper("page", "controls")
        self.assertEqual((self.pushed("go")["to"], self.pushed("go").get("turn")), ("controls", None), "that page does it itself")
        self.computer.helper("shown", "40")      # Music notices late that it is gone. PhoneBox no longer told it that Tasks came
        self.assertEqual(self.pushed("page"), 41, "Tasks is still on screen")
        self.computer.helper("shown", "10")      # a page that is not Dekko's
        self.assertEqual(self.pushed("page"), 10)
        self.assertFalse([path for _, path in self.box.asked if "goto" in path])
        self.computer.helper("page", "music")
        self.assertIn(("POST", "/api/goto/dekko-music?countdown=0"), self.box.asked)
        self.box.asked.clear()
        self.computer.helper("page", "next")
        self.assertFalse([path for _, path in self.box.asked if "goto" in path])
        self.computer.helper("media", "here")      # the island
        self.assertIn(("POST", "/api/media/playpause"), self.box.asked)
        self.assertLess(abs(self.pushed("here") - time.time() * 1000), 20_000)
        self.computer.helper("seek", "61000")
        self.assertIn(("POST", "/api/media/seek?ms=61000"), self.box.asked)

    def test_do_not_disturb_of_other_desktops(self):
        for desktop, setting, silent in (("ubuntu:GNOME", "org.gnome.desktop.notifications show-banners", "false"), ("X-Cinnamon", "org.cinnamon.desktop.notifications display-notifications", "false"),
                                         ("MATE", "org.mate.NotificationDaemon do-not-disturb", "true")):
            loud = {"true": "false", "false": "true"}[silent]
            with self.subTest(desktop):
                self.computer.desktop = desktop
                self.computer.write_state(mako=False, settings={setting: loud})
                for on, now in ((True, silent), (False, loud)):
                    self.assertEqual(self.computer.helper("dnd"), 0, self.computer.said)
                    self.assertEqual((json.loads(self.computer.state.read_text())["settings"][setting], self.pushed("dnd")), (now, {"on": on}))
        self.computer.desktop = "XFCE"
        self.computer.write_state(settings={})      # until somebody switches it for the first time Xfce does not know the word
        for on in (True, False, True):
            self.assertEqual(self.computer.helper("dnd"), 0, self.computer.said)
            self.assertEqual((json.loads(self.computer.state.read_text())["settings"], self.pushed("dnd")), ({"/do-not-disturb": "true" if on else "false"}, {"on": on}))

    def test_refuses_what_it_does_not_know(self):
        self.computer.called()
        for words in (["open", "nothing"], ["open", "gone"], ["volume", "loud"], ["volume", "-1"], ["page", "../x"], ["media", "stop"], ["join", "1"], ["task", "../x"], ["sh"], []):
            self.assertEqual(self.computer.helper(*words), 1, words)
        self.assertNotIn("xdg-open", " ".join(self.computer.called()))

    def test_watcher(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        self.box.state = {"media": {"app": "Chromium", "title": "Slow Tide", "artist": "The Quiet Meridian", "playing": True, "artId": 1, "durMs": 1000}}
        self.screen.windows = [["0x1", "chrome-music.youtube.com__-Default", "Slow Tide"], ["0x2", "org.example.Editor", "Letter"]]
        colours = self.computer.path / ".local/state/omarchy/current/theme/colors.toml"
        colours.parent.mkdir(parents=True)
        colours.write_text('background = "#1A1B26"\nforeground = "#a9b1d6"\n')
        self.computer.write_state(sources=SOURCES, recorders=RECORDERS)
        wayland = FakeWayland(self.computer.runtime)
        self.addCleanup(wayland.close)
        watcher = subprocess.Popen([str(self.computer.share / "bin/dekko-linux"), "watch"], env=self.computer.env(WAYLAND_DISPLAY="wayland-1"), stderr=subprocess.PIPE, text=True)
        try:
            self.assertTrue(until(lambda: self.pushed("music") is not None and self.pushed("dnd") is not None))
            self.assertEqual(self.pushed("running"), ["editor"])
            self.assertIs(self.pushed("locked"), False)
            self.assertEqual([self.pushed(key) for key in ("music", "open-music", "paused")], [True, True, 0], "music in a browser's own window is music")
            self.assertEqual(self.pushed("theme"), {"background": "#1a1b26", "foreground": "#a9b1d6"})
            self.assertEqual((self.pushed("live")["microphone"], self.pushed("live")["muted"]), (["Meet"], False))
            self.assertTrue(until(lambda: sorted(wayland.waits.values()) == [600_000, 1_800_000]), "it did not ask the desktop when nobody is there")
            wayland.tell(quiet=True)
            time.sleep(.3)
            self.assertIs(self.pushed("away"), False, "in a call, with music on")
            self.assertEqual(self.pushed("dnd"), {"on": False})
            self.computer.write_state(quiet=True)      # switched at the computer, and nothing is tapped
            self.assertTrue(until(lambda: self.pushed("dnd") == {"on": True}, 9), "the phone says something else than the computer, and a tap would do the opposite")
            self.computer.helper("microphone")
            self.assertTrue(until(lambda: self.pushed("live")["muted"]), "mute")
            self.computer.write_state(recorders=[])      # the call ends: the microphone is given back
            self.computer.helper("dnd")      # any tap makes the watcher look
            self.assertTrue(until(lambda: self.pushed("live")["microphone"] == []))
            self.assertTrue(until(lambda: "pactl set-source-mute usb 0" in self.computer.log.read_text()), "it stayed muted")
            self.assertTrue(until(lambda: not (self.computer.share / "state/muted-microphones.json").exists()))
            self.screen.windows.pop()
            self.screen.tell("closewindow>>2")
            self.assertTrue(until(lambda: self.pushed("running") == []), "it did not hear of a closed window")
            self.screen.locked = True
            colours.write_text('background = "#eff1f5"\nforeground = "#4c4f69"\n')
            self.assertTrue(until(lambda: self.pushed("locked") is True and self.pushed("theme")["background"] == "#eff1f5"))
            if sys.platform == "linux":      # the kernel tells: no look every two seconds is as quick
                for colour in ("#102030", "#203040", "#304050"):
                    began = time.monotonic()
                    colours.write_text(f'background = "{colour}"\nforeground = "#4c4f69"\n')
                    self.assertTrue(until(lambda: self.pushed("theme")["background"] == colour))      # noqa: B023
                    self.assertLess(time.monotonic() - began, .8)
            asked = len(self.box.asked)
            time.sleep(3)
            self.assertLess(len(self.box.asked) - asked, 6, "it asks too often")
        finally:
            watcher.terminate()
            said = watcher.communicate()[1]
        self.assertNotIn("Traceback", said)

    def test_the_desktops_wallpaper_is_sent_only_where_it_is_wanted(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        file, colours = self.computer.share / "config.json", self.computer.path / ".local/state/omarchy/current/theme/colors.toml"
        colours.parent.mkdir(parents=True)
        colours.write_text('background = "#1A1B26"\nforeground = "#a9b1d6"\n')
        for chosen, sent in ((True, True), ("phonebox", False), (False, False)):
            file.write_text(json.dumps({**json.loads(file.read_text()), "wallpaper": chosen}))
            self.box.pushed.clear()
            watcher = subprocess.Popen([str(self.computer.share / "bin/dekko-linux"), "watch"], env=self.computer.env(), stderr=subprocess.DEVNULL)
            try:
                self.assertTrue(until(lambda: "dekko-theme" in self.box.pushed), "the colours come after the wallpaper")
                self.assertEqual("dekko-wallpaper" in self.box.pushed, sent, chosen)
            finally:
                watcher.terminate()
                watcher.wait()


class Commands(OnLinux, RunsCommands):
    def setUp(self):
        super().setUp()
        self.computer = self.installed({"browsers": ["Chromium"], "shortcuts": {"grid": COMMANDS, "more": [{"name": "Second", "grid": [{"name": "Letters", "path": "~/state.json"}]}]}})
        self.act, self.state = self.computer.helper, self.computer.share / "state"

    def test_a_file_opens_in_its_usual_app(self):
        self.act("open", "letters")
        self.assertTrue(self.computer.ran(f"xdg-open {self.computer.path}/state.json"))

    def test_uninstalling_ends_what_still_runs(self):
        self.act("open", "long")
        self.assertTrue(until(lambda: len(sleeping()) == 2))
        self.assertEqual(self.computer.dekko("uninstall"), 0, self.computer.said)
        self.assertEqual(sleeping(), [])
        time.sleep(.3)
        self.assertEqual([key for key in self.box.pushed if key.startswith("dekko-")], [])

    @unittest.skipUnless(Path("/proc/self").exists(), "looks for the recorder where Linux lists its programs")
    def test_uninstalling_saves_a_recording(self):
        film, recorder = self.computer.path / "film.mp4", self.computer.path / "gpu-screen-recorder"
        recorder.write_text(f"""#!{sys.executable}
import pathlib, signal, sys, time
def end(*_):
    pathlib.Path(sys.argv[-1]).write_text("whole")
    sys.exit()
signal.signal(signal.SIGINT, end)
print("on", flush=True)
time.sleep(60)
""")
        recorder.chmod(0o755)
        process = subprocess.Popen([str(recorder), "-o", str(film)], stdout=subprocess.PIPE)
        threading.Thread(target=process.wait, daemon=True).start()      # as the system would, once the helper that started it has gone
        self.assertEqual(process.stdout.readline(), b"on\n")
        (self.state / "recording").write_text(f"{process.pid}\n{film}")
        self.assertEqual(self.computer.dekko("uninstall"), 0, self.computer.said)
        self.assertEqual(film.read_text(), "whole")
        process.stdout.close()

    def test_the_commands_stay_on_the_computer(self):
        self.assertNotIn("no such thing", json.dumps(self.box.settings))


class NobodyThere(unittest.TestCase):
    def desktop(self, **more):
        folder = tempfile.TemporaryDirectory(dir="/tmp")
        self.addCleanup(folder.cleanup)
        fake = FakeWayland(Path(folder.name), **more)
        self.addCleanup(fake.close)
        with mock.patch.object(idle, "RUNTIME", Path(folder.name)), mock.patch.dict(os.environ, {"WAYLAND_DISPLAY": "wayland-1"}):
            asks = idle.Idle({"away": 600, "dark": 1800})
        self.addCleanup(asks.close)
        return fake, asks

    def test_says_who_is_there(self):
        fake, asks = self.desktop()
        self.assertTrue(until(lambda: len(fake.waits) == 2 or select.select([asks], [], [], .01)[0] and asks.read()))      # it answers in pieces
        self.assertEqual(asks.now, {"away": False, "dark": False})
        fake.tell(quiet=True, longest=600_000)
        self.assertTrue(asks.read())
        self.assertEqual(asks.now, {"away": True, "dark": False})
        fake.tell(quiet=False, longest=600_000)
        self.assertTrue(asks.read())
        self.assertEqual(asks.now, {"away": False, "dark": False})

    def test_a_desktop_that_names_its_clock_before_its_seat(self):
        """niri does."""
        fake, asks = self.desktop(offers=("ext_idle_notifier_v1", "wl_compositor", "wl_seat"))
        self.assertTrue(until(lambda: len(fake.waits) == 2 or select.select([asks], [], [], .01)[0] and asks.read()))
        fake.tell(quiet=True, longest=600_000)
        self.assertTrue(asks.read())
        self.assertEqual(asks.now, {"away": True, "dark": False})

    def test_a_desktop_without_it_and_one_that_ends(self):
        fake, asks = self.desktop(offers=("wl_seat",))
        self.assertFalse(asks.read())
        self.assertEqual(asks.now, {"away": False, "dark": False})
        fake.link.shutdown(socket.SHUT_RDWR)
        with self.assertRaises(OSError):
            while True:
                asks.read()


class WithTheStopwatch(unittest.TestCase):
    def test_standby_waits(self):
        """Somebody works on paper, and wants to see the time."""
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        now, sent = time.time(), {}
        one = mock.Mock(spec=watcher.Watcher, playing=False, live={}, last_tap=time.monotonic() - 9000, ears=mock.Mock(quiet=lambda: {"away": True, "dark": True}), send=sent.__setitem__)
        with mock.patch.object(watcher, "STATE", Path(folder.name)):
            for session, seen, waits in ((None, now, False), ({"since": now - 5000}, now - 9, True), ({"since": now - 5000}, now - 90, False),      # its service ended long ago
                                         ({"since": None, "held": "finger"}, now, False), (7, "?", False)):
                (Path(folder.name) / "stopwatch.json").write_text(json.dumps({"session": session, "seen": seen}))
                watcher.Watcher.send_away(one)
                self.assertEqual(sent, {"away": not waits, "dark": not waits}, session)
            (Path(folder.name) / "stopwatch.json").unlink()
            watcher.Watcher.send_away(one)
            self.assertIs(sent["away"], True)


class StopwatchOnADesktop(unittest.TestCase):
    """Omarchy's lock is a part of its own shell. logind hears neither of it nor of hands that left, so the desktop itself is asked."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory(dir="/tmp")
        self.addCleanup(folder.cleanup)
        self.addCleanup(mock.patch.stopall)
        mock.patch.dict(stopwatch._desktop, {"link": None, "next": 0}).start()
        self.addCleanup(stopwatch.let_go)
        self.runtime, self.logind, self.hint = Path(folder.name), 0, "no"
        for place, name, value in ((desktop, "RUNTIME", self.runtime), (idle, "RUNTIME", self.runtime), (sys, "platform", "linux"), (stopwatch.tasks, "WINDOWS", False),
                                   (stopwatch.tasks, "idle_seconds", lambda: self.logind), (system, "output", lambda words: self.hint),
                                   (programs, "output", lambda words: "WAYLAND_DISPLAY=wayland-1\n")):
            mock.patch.object(place, name, value).start()
        mock.patch.dict(os.environ, {"DBUS_SESSION_BUS_ADDRESS": f"unix:path={self.runtime}/none", "XDG_CURRENT_DESKTOP": ""}).start()
        os.environ.pop("WAYLAND_DISPLAY", None)      # its service started before the desktop did

    def test_it_hears_of_the_lock(self):
        screen = FakeHyprland(self.runtime)
        self.addCleanup(screen.close)
        self.assertIs(stopwatch.is_locked(), False)
        screen.locked = True
        self.assertIs(stopwatch.is_locked(), True)
        screen.close()
        self.assertIs(stopwatch.is_locked(), False)
        self.hint = "yes"
        self.assertIs(stopwatch.is_locked(), True, "logind, on any other desktop")

    def test_and_that_nobody_is_there(self):
        wayland = FakeWayland(self.runtime)
        self.addCleanup(wayland.close)
        self.assertTrue(until(lambda: stopwatch.untouched() == 0 and wayland.waits))
        self.assertEqual(list(wayland.waits.values()), [stopwatch.tasks.IDLE * 1000])
        wayland.tell(quiet=True)
        self.assertTrue(until(lambda: stopwatch.untouched() >= stopwatch.tasks.IDLE))
        wayland.tell(quiet=False)
        self.assertTrue(until(lambda: stopwatch.untouched() == 0))

    def test_a_desktop_that_does_not_tell_or_has_ended(self):
        self.logind = 120
        wayland = FakeWayland(self.runtime, offers=("wl_seat",))
        self.assertTrue(until(lambda: stopwatch.untouched() == 120 and wayland.last > 1), "logind may know")
        wayland.link.shutdown(socket.SHUT_RDWR)
        wayland.close()
        (self.runtime / "wayland-1").unlink()
        self.logind = 0
        self.assertEqual(stopwatch.untouched(), 0)
        later, soon = FakeWayland(self.runtime), time.monotonic
        self.addCleanup(later.close)
        self.assertFalse(until(lambda: stopwatch.untouched() or later.waits, .3), "not every ten seconds")
        with mock.patch.object(time, "monotonic", lambda: soon() + stopwatch.AGAIN):
            self.assertTrue(until(lambda: stopwatch.untouched() == 0 and later.waits), "somebody signed in again")


class Parts(unittest.TestCase):
    """Without any process: what the pieces make of what they read."""

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.path = Path(self.temporary.name)
        env = {"HOME": self.temporary.name, "XDG_DATA_HOME": str(self.path / "data"), "XDG_DATA_DIRS": str(self.path / "shared"), "XDG_CURRENT_DESKTOP": "Hyprland",
               "XDG_STATE_HOME": str(self.path / "state"), "XDG_CONFIG_HOME": str(self.path / "config"), "XDG_CACHE_HOME": str(self.path / "cache")}
        patch = mock.patch.dict(os.environ, env)
        patch.start()
        self.addCleanup(patch.stop)

    def write(self, name, text):
        place = self.path / name
        place.parent.mkdir(parents=True, exist_ok=True)
        place.write_text(text)
        return place

    def test_what_systemd_knows_of_the_session(self):
        said = "PATH=/new:/bin\nXAUTHORITY=/tmp/new\nDISPLAY=:1\nODD=$'a\\nb'\n"
        with mock.patch.dict(os.environ, {"PATH": "/bin:/own", "XAUTHORITY": "/tmp/own"}), mock.patch.object(programs, "output", return_value=said):
            os.environ.pop("DISPLAY", None)
            programs.get_ready()
            self.assertEqual([os.environ.get(name) for name in ("PATH", "XAUTHORITY", "DISPLAY", "ODD")], ["/bin:/own:/new", "/tmp/own", ":1", None], "whoever was started by PhoneBox is in the session already")
            programs.get_ready(newer=True)
            self.assertEqual(os.environ["XAUTHORITY"], "/tmp/new", "the watcher was started by systemd, maybe in the session before")

    def test_programs_in_a_wrapper(self):
        """On NixOS many programs are started by a file with their name, and run as .name-wrapped. Linux keeps fifteen letters of it."""
        for process, name in ((11, "swaybg"), (12, ".hyprpaper-wrap"), (13, ".awww-daemon-wr"), (14, ".other-wrapped")):
            self.write(f"proc/{process}/comm", name + "\n")
        with mock.patch.object(processes, "Path", lambda path: self.path / path.lstrip("/")):
            self.assertEqual(processes.running("swaybg", "hyprpaper", "awww-daemon", "swww-daemon"), {"swaybg": 11, "hyprpaper": 12, "awww-daemon": 13})

    def test_apps(self):
        for name, text in DESKTOP_FILES.items():
            self.write(f"shared/applications/{name}.desktop", f"[Desktop Entry]\n{text}\n")
        self.write("data/applications/top.desktop", "[Desktop Entry]\nName=My top\nExec=env A=1 top -d 1 %f\n")
        shown = [app.name for app in apps.everything() if app.is_shown()]
        self.assertEqual(sorted(shown), ["Chromium", "Foot", "My top", "Text Editor", "WhatsApp"])
        for wanted in ("Text Editor", "text editor", "org.example.editor", "org.example.Editor.desktop", "Texteditor", "editor"):
            self.assertEqual(apps.find(wanted).id, "org.example.Editor", wanted)
        self.assertEqual(apps.find("top").command, ["env", "A=1", "top", "-d", "1"])
        self.assertIsNone(apps.find("nothing"))
        own = str(self.write("own.desktop", "[Desktop Entry]\nName=Own\nExec=own\n"))
        self.assertEqual(apps.find(own).command, ["own"])
        editor = apps.by_name("org.example.Editor")
        for language, here in ((":", []), ("C.UTF-8:", []), ("fr_FR.UTF-8:", []), ("de_AT.UTF-8:", ["Texteditor"]), ("pt_BR.UTF-8:", ["Editor de texto"]), ("pt_PT@euro:", ["Editor simples"]), ("en_GB.UTF-8:de:en", ["Texteditor"])):
            lang, _, languages = language.partition(":")
            with mock.patch.dict(os.environ, {"LANGUAGE": languages, "LC_ALL": "", "LC_MESSAGES": "", "LANG": lang}):
                self.assertEqual(editor.names, [*here, "Text Editor"], language)
        for path in (own, "~/own.desktop", "~nobody-here/own.desktop", "../../own", ".desktop", ""):
            self.assertIsNone(apps.by_name(path), "a notification can say anything about the app it is from: " + path)
        whatsapp = apps.find("WhatsApp")
        self.assertTrue(whatsapp.owns("brave-web.whatsapp.com__-Default"))
        self.assertFalse(whatsapp.owns("brave-web.example.com__-Default"))
        self.assertFalse(whatsapp.owns(""))

    def test_which_windows_show_a_site(self):
        site = {"url": "https://example.com/reader?x=1", "match": None}
        for kind, fits in (("chrome-example.com__reader-Default", True), ("brave-example.com__reader-Profile_1", True), ("chrome-example.com__reader_two-Default", False),
                           ("chrome-example.org__reader-Default", False), ("firefox", False)):
            self.assertIs(apps.site_owns(site, kind), fits, kind)
        self.assertTrue(apps.site_owns({"url": "https://example.com/reader/", "match": None}, "chrome-example.com__reader_-Default"))
        self.assertTrue(apps.site_owns({"url": "https://example.com/", "match": "example.com/inbox"}, "chrome-example.com__inbox_7-Default"))

    def test_themes(self):
        self.assertIsNone(theme.read())
        self.assertIsNone(theme.stamp())
        self.write("cache/wal/colors.json", json.dumps({"special": {"background": "#101010", "foreground": "#EEEEEE"}, "colors": {"color1": "#aa0000", "color4": "#0000aa", "color5": "red"}}))
        self.assertEqual(theme.read(), {"background": "#101010", "foreground": "#eeeeee", "accent": "#0000aa", "red": "#aa0000"})
        before = theme.stamp()
        self.write("state/omarchy/current/theme/colors.toml", 'mode = "dark"\nbackground = "#1a1b26"\nforeground = "#a9b1d6"\naccent = "#7aa2f7"\nmagenta = "#ad8ee6"\nred = "javascript:"\n')
        self.assertEqual(theme.read(), {"background": "#1a1b26", "foreground": "#a9b1d6", "accent": "#7aa2f7", "purple": "#ad8ee6"})
        self.assertNotEqual(theme.stamp(), before)

    def test_wallpaper(self):
        self.assertEqual(theme.wallpaper(), (None, None))
        link = self.path / "state/omarchy/current/background"
        for name in ("hills.jpg", "sea.jpg"):
            picture = self.write(f"pictures/{name}", name)
            link.parent.mkdir(parents=True, exist_ok=True)
            link.unlink(missing_ok=True)
            link.symlink_to(picture)
            path, stamp = theme.wallpaper()
            self.assertEqual(path, picture.resolve())
        link.unlink()
        link.symlink_to(self.path / "pictures/hills.jpg")
        self.assertNotEqual(theme.wallpaper()[1], stamp)
        self.assertIn(link.parent, theme.folders())
        self.assertIn(link.parent / "theme", theme.folders())
        own = self.write(".config/dekko/wallpaper", "the one somebody chose for the phone goes first")
        self.assertEqual(theme.wallpaper()[0], own.resolve())

    def on(self, desktop, **said):
        """On this desktop, whose gsettings says that."""
        backdrop._known.clear()
        asked = []

        def output(words, seconds=5):
            asked.append(words)
            found = [(setting.split(" ", 1), value) for setting, value in said.get("settings", {}).items()]
            if words[1] == "list-recursively":
                return "".join(f"{schema} {key} {value}\n" for (schema, key), value in found if schema == words[2]) or None
            return next((value + "\n" for place, value in found if place == words[2:]), None)
        mock.patch.dict(os.environ, {"XDG_CURRENT_DESKTOP": desktop, "XDG_CONFIG_DIRS": str(self.path / "etc")}).start()
        mock.patch.object(backdrop, "output", output).start()
        self.addCleanup(mock.patch.stopall)
        return asked

    def test_wallpaper_of_gnome_cinnamon_and_mate(self):
        hills, night, stripes = (self.write(f"my pictures/{name}", name) for name in ("hills é.jpg", "night.jpg", "stripes.png"))
        address = lambda path: repr("file://" + quote(str(path)))      # noqa: E731
        gnome, cinnamon, mate, looks = "org.gnome.desktop.background", "org.cinnamon.desktop.background", "org.mate.background", "org.gnome.desktop.interface color-scheme"
        settings = {f"{gnome} picture-uri": address(hills), f"{gnome} picture-uri-dark": address(night), f"{gnome} picture-options": "'zoom'", looks: "'default'"}
        for desktop, more, picture in (("ubuntu:GNOME", {}, hills), ("GNOME", {looks: "'prefer-dark'"}, night), ("GNOME", {looks: "'prefer-dark'", f"{gnome} picture-uri-dark": "''"}, hills),
                                       ("Budgie:GNOME", {}, hills), ("GNOME", {f"{gnome} picture-options": "'none'"}, None), ("GNOME", {f"{gnome} picture-uri": "'file:///gone.jpg'"}, None),
                                       ("X-Cinnamon", {f"{cinnamon} picture-uri": address(night), f"{cinnamon} picture-options": "'zoom'"}, night),
                                       ("MATE", {f"{mate} picture-filename": repr(str(stripes)), f"{mate} picture-options": "'stretched'"}, stripes), ("Hyprland", {}, None)):
            asked = self.on(desktop, settings={**settings, **more})
            self.assertEqual(theme.wallpaper()[0], picture and picture.resolve(), (desktop, more))
            times = len(asked)
            theme.wallpaper()
            self.assertEqual(len(asked), times, "nobody is asked again while nothing changed: this is looked at every two seconds")
        self.on("GNOME", settings=settings)
        before = theme.wallpaper()[1]
        self.write("config/dconf/user", "changed")
        settings[f"{gnome} picture-uri"] = address(night)
        path, stamp = theme.wallpaper()
        self.assertEqual((path, stamp == before), (night.resolve(), False), "asked again after a change")

    def test_wallpaper_that_changes_with_the_day(self):
        small, large = self.write("small.jpg", "s"), self.write("large.jpg", "l")
        for text in (f"<file>{large}</file>", f"<file><size width='1080' height='2160'>/none.jpg</size><size width='640' height='400'>{small}</size><size width='1920' height='1200'>{large}</size></file>"):
            show = self.write("day.xml", f"<background><starttime><year>2020</year></starttime><static><duration>9</duration>{text}</static><static><file>{small}</file></static></background>")
            self.on("GNOME", settings={"org.gnome.desktop.background picture-uri": repr(f"file://{show}")})
            self.assertEqual(theme.wallpaper()[0], large.resolve())
        self.write("day.xml", "<background><stat")
        self.on("GNOME", settings={"org.gnome.desktop.background picture-uri": repr(f"file://{show}")})
        self.assertEqual(theme.wallpaper(), (None, None))

    def test_wallpaper_of_plasma(self):
        for size in ("1280x1024.png", "1280x800.png", "3840x2160.png", "1080x1920.png"):
            self.write(f"none/wallpapers/Next/contents/images/{size}", size)
            self.write(f"none/wallpapers/Next/contents/images_dark/{size}", "dark " + size)
        mock.patch.dict(os.environ, {"XDG_DATA_DIRS": str(self.path / "none")}).start()
        photo = self.write("photos/sea 1.jpg", "sea")
        desk = lambda image, plugin="org.kde.image", activity="now", number=1: (      # noqa: E731
            f"[Containments][{number}]\nactivityId={activity}\nlastScreen=0\nplugin=org.kde.plasma.folder\nwallpaperplugin={plugin}\n\n[Containments][{number}][Wallpaper][{plugin}][General]\n{image}\n\n")
        panel = "[ActionPlugins][0]\nMiddleButton;NoModifier=org.kde.paste\n\n[Containments][2]\nactivityId=\nlastScreen=0\nplugin=org.kde.panel\nwallpaperplugin=org.kde.image\n\n"
        self.write("config/kactivitymanagerdrc", "[main]\ncurrentActivity=now\n")
        self.write("none/plasma/look-and-feel/org.kde.breeze.desktop/contents/defaults", "[Wallpaper]\nImage=Next\n")
        package = self.path / "none/wallpapers/Next/contents"
        for text, more, picture in ((desk(f"Image=file://{quote(str(photo))}"), "", photo), (desk(f"Image={photo}"), "", photo), (desk(f"Image=file://{package.parent}/"), "", package / "images/1280x800.png"),
                                    (desk(f"Image=file://{package.parent}/"), "[Colors:Window]\nBackgroundNormal=32,35,38\n", package / "images_dark/1280x800.png"),
                                    (desk("FillMode=2"), "[KDE]\nLookAndFeelPackage=org.kde.breeze.desktop\n", package / "images/1280x800.png"), (desk("FillMode=2"), "", package / "images/1280x800.png"),
                                    (desk("Color=1,2,3", "org.kde.color"), "", None), (desk("Image=/none.jpg", activity="before", number=7) + desk(f"Image={photo}", "org.kde.slideshow", number=8), "", photo)):
            self.write("config/plasma-org.kde.plasma.desktop-appletsrc", panel + text)
            self.write("config/kdeglobals", more)
            self.on("KDE")
            self.assertEqual(theme.wallpaper()[0], picture and picture.resolve(), (text, more))

    def test_wallpaper_of_xfce_and_lxqt(self):
        photo, other = self.write("my photo.jpg", "p"), self.write("other.jpg", "o")
        comes_with = {"screen0/monitor0/image-show": "true", "screen0/monitor0/last-image": other}
        for said, picture in ((comes_with, other), ({**comes_with, "screen0/monitoreDP-1/workspace0/image-style": 5, "screen0/monitoreDP-1/workspace0/last-image": photo}, photo),
                              ({"screen0/monitorDP-9/workspace0/last-image": "/gone.jpg", "screen0/monitoreDP-1/workspace0/last-image": photo}, photo),
                              ({"screen0/monitoreDP-1/workspace0/image-style": 0, "screen0/monitoreDP-1/workspace0/last-image": photo}, None), ({}, None)):
            self.on("XFCE")
            lines = "".join(f"/backdrop/{name:<60}  {value}\n" for name, value in said.items())
            with mock.patch.object(backdrop, "output", lambda words, lines=lines: lines if words == ["xfconf-query", "-c", "xfce4-desktop", "-lv"] else None):
                self.assertEqual(theme.wallpaper()[0], picture and picture.resolve(), said)
        for mode, picture in (("stretch", photo), ("none", None)):
            self.write("config/pcmanfm-qt/lxqt/settings.conf", f"[Behavior]\nx=1\n[Desktop]\nWallpaper={photo}\nWallpaperMode={mode}\n")
            self.on("LXQt")
            self.assertEqual(theme.wallpaper()[0], picture and picture.resolve())

    def test_wallpaper_of_hyprland_sway_and_niri(self):
        """They have none of their own. A program shows it, and that one can be asked."""
        photo, other = self.write("my photo.jpg", "p"), self.write("other.jpg", "o")
        swww = lambda what: f": HEADLESS-1: 1280x720, scale: 1, currently displaying: {what}\n: DP-2: 1920x1080, scale: 1, currently displaying: image: {other}\n"      # noqa: E731
        paper = "config/hypr/hyprpaper.conf"
        for runs, words, answers, conf, picture in (
                ({"swaybg": 7}, ["swaybg", "-o", "*", "-i", str(photo), "-m", "fill", ""], {}, "", photo), ({"swaybg": 7}, ["swaybg", "--color", "#112233", ""], {}, "", None),
                ({"swaybg": 7}, ["swaybg", f"--image={photo}", ""], {}, "", photo),
                ({"awww-daemon": 8}, [], {"awww query": swww(f"image: {photo}")}, "", photo), ({"swww-daemon": 8}, [], {"swww query": swww("color: 112233")}, "", other),
                ({"hyprpaper": 9}, [], {}, f"# mine\npreload = {other}\nwallpaper = DP-1, {photo}\nwallpaper = DP-2, {other}\n", photo), ({"hyprpaper": 9}, [], {}, f"wallpaper = ,contain:{photo}\n", photo),
                ({"hyprpaper": 9}, [], {}, f"$pic = {photo}\nwallpaper {{\n    monitor =\n    path = $pic\n    fit_mode = cover\n}}\n", photo), ({}, [], {}, f"wallpaper = ,{photo}\n", None),
                ({"hyprpaper": 9}, [], {}, f"$all = {photo.parent}\n$pic = $all/{photo.name}\nwallpaper = ,$pic\n", photo), ({"hyprpaper": 9}, [], {}, f"wallpaper = ,$XDG_CONFIG_HOME/../{photo.name}\n", photo),
                ({"hyprpaper": 9}, [], {"hyprctl hyprpaper listactive": f"DP-1 = {photo}\nDP-2 = {other}"}, f"wallpaper = ,{other}\n", photo),      # a script has shown another one since, asked of 0.7
                ({"hyprpaper": 9}, [], {"hyprctl hyprpaper listactive": f"DP-1: {photo}\nDP-2: {other}\n"}, f"wallpaper = ,{other}\n", photo),      # and of 0.8
                ({"hyprpaper": 9}, [], {"hyprctl hyprpaper listactive": "error: can't send: hyprpaper protocol version too low (hyprpaper too old)\n"}, f"wallpaper = ,{photo}\n", photo)):
            self.write(paper, conf)
            for desktop in ("Hyprland", "niri", "sway:wlroots"):
                self.on(desktop)
                with mock.patch.object(backdrop.processes, "running", lambda *names, runs=runs: runs), mock.patch.object(backdrop.processes, "words", lambda process, words=words: words), \
                        mock.patch.object(backdrop, "output", lambda words, seconds=5, answers=answers: answers.get(" ".join(words))):
                    self.assertEqual(theme.wallpaper()[0], picture and picture.resolve(), (runs, conf))
        now, asked = time.monotonic(), []
        self.on("sway")
        with mock.patch.object(backdrop.processes, "running", lambda *names: asked.append(1) or {}), mock.patch.object(backdrop.time, "monotonic", lambda: now):
            for step in (0, 2, 2, 2, 2, 2, 2):      # nothing says that it has changed, so it is asked now and then
                now += step
                theme.wallpaper()
        self.assertEqual(len(asked), 2)

    def test_wallpaper_of_pywal(self):
        photo = self.write("photo.jpg", "p")
        self.write("cache/wal/colors.json", json.dumps({"wallpaper": str(photo), "special": {"background": "#101010", "foreground": "#eeeeee"}, "colors": {}}))
        self.on("sway")
        self.assertEqual(theme.wallpaper()[0], photo.resolve())

    def test_wallpaper_is_made_small(self):
        small, large = b"RIFF1234WEBP", b"RIFF1234WEBP" + bytes(pictures.MOST_BYTES)
        photo = self.write("photo.jpg", "")
        photo.write_bytes(b"\xff\xd8\xff" + bytes(100))
        asked = []

        def magick(words, data=None):
            asked.append(words)
            if words[-1] == "ppm:-":
                return b"P6"
            if words[0] == "ffmpeg":
                return None
            quality, (kind, file) = words[words.index("-quality") + 1], words[-1].split(":", 1)
            Path(file).write_bytes((large if int(quality) > 45 else small) + quality.encode())
            return b""

        def ffmpeg(words, data=None):
            asked.append(words)
            for quality, file in zip([words[i + 1] for i, word in enumerate(words) if word == "-q:v"], [words[i + 2] for i, word in enumerate(words) if word == "-f"]):
                Path(file).write_bytes((large if int(quality) > 45 else small) + quality.encode())
            return b""
        for tool in (magick, ffmpeg):
            asked.clear()
            with self.subTest(tool.__name__), mock.patch.object(pictures, "first", lambda *names: names[0]), mock.patch.object(pictures, "_run", tool), mock.patch.object(pictures, "_made", {}):
                address = pictures.wallpaper(photo)
                self.assertEqual(base64.b64decode(address.split("base64,")[1]), small + b"44", "the best one that fits")
                self.assertTrue(address.startswith("data:image/webp;base64,"))
                times = len(asked)
                copy = self.write("copy/photo.jpg", "")
                copy.write_bytes(photo.read_bytes())
                self.assertEqual(pictures.wallpaper(copy), address)
                self.assertEqual(len(asked), times, "made twice, though it is the same picture")
                self.assertIsNone(pictures.wallpaper(self.write("words.jpg", "not a picture")))
        with mock.patch.object(pictures, "first", lambda *_: None):
            self.assertIsNone(pictures.wallpaper(photo), "nothing here can make it small")

    def test_kinds_of_wallpaper(self):
        """What GNOME, Debian and others bring along is not only JPEG and PNG."""
        for name, data, there, words in (("a.jxl", b"\xff\x0a1", "ffmpeg", None), ("b.jxl", b"\0\0\0\x0cJXL \r\n\x87\n", "ffmpeg", None), ("c.avif", b"\0\0\0\x1cftypavif", "ffmpeg", None),
                                         ("d.svg", b"<svg/>", "rsvg-convert", ["rsvg-convert", "-w", "1280"]), ("e.SVG", b"<svg/>", "magick", ["magick", "-background", "none"]),
                                         ("f.svg", b"<svg/>", "gdk-pixbuf-thumbnailer", ["gdk-pixbuf-thumbnailer", "-s", "1280"]), ("f.svg", b"<svg/>", "ffmpeg", None), ("g.txt", b"ftyp avif", "ffmpeg", None)):
            path, asked, smaller = self.path / name, [], []
            path.write_bytes(data)
            with mock.patch.object(pictures, "first", lambda *names, there=there: next((one for one in names if one[0] == there), None)), mock.patch.object(pictures, "_made", {}), \
                    mock.patch.object(pictures, "_run", lambda words, data=None, asked=asked: asked.append(words) or Path(words[-1].removeprefix("png:")).write_bytes(b"\x89PNG drawn")), mock.patch.object(pictures, "_smaller", lambda data, smaller=smaller: smaller.append(data) or "small"):
                self.assertEqual(pictures.wallpaper(path), "small" if words or name[0] in "abc" else None, name)
            self.assertEqual([words[:3] for words in asked], [words] if words else [], name)
            self.assertEqual(smaller, [b"\x89PNG drawn"] if words else [data] if name[0] in "abc" else [], name)

    def test_a_cover_is_cut_square_and_never_made_larger(self):
        jpeg, asked = b"\xff\xd8\xff" + b"small", []
        def tool(words, data=None):      # ImageMagick, asked for a size and for a picture
            asked.append(words)
            return b"1280 720" if words[-1] == "info:" else jpeg
        with mock.patch.object(pictures, "first", lambda *names: names[0]), mock.patch.object(pictures, "_run", tool):
            self.assertEqual(pictures.cover(b"\xff\xd8\xff" + b"large"), "data:image/jpeg;base64," + base64.b64encode(jpeg).decode())
            self.assertIn("600x600", asked[-1])
            with mock.patch.object(pictures, "_run", lambda words, data=None: (asked.append(words), b"300 200" if words[-1] == "info:" else jpeg)[1]):
                pictures.cover(b"\x89PNG" + b"a small one")
            self.assertIn("200x200", asked[-1])
            self.assertIsNone(pictures.cover(b"no picture"))

    @unittest.skipUnless(shutil.which("magick") or shutil.which("convert"), "needs ImageMagick")
    def test_a_cover_with_the_real_program(self):
        self.assertTrue(pictures.cover((ROOT / "docs/media/logo.png").read_bytes()).startswith("data:image/jpeg;base64,/9j/"))

    def test_calls_in_a_calendar(self):
        feed = ("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Design review\r\nDESCRIPTION:Join here: https://meet.goo\r\n gle.com/abc-defg-hij\\nBring notes\r\nEND:VEVENT\r\n"
                "BEGIN:VEVENT\r\nSUMMARY;LANGUAGE=en:Planning\\, part 2\r\nLOCATION:https://evil.example/zoom.us\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")
        self.assertEqual(meetings.calls_in_feed(feed, meetings.SERVICES), {"Design review": ("Meet", "https://meet.google.com/abc-defg-hij")})
        self.assertIsNone(meetings.call_in("https://notzoom.us/j/1", meetings.SERVICES))

    def test_meetings(self):
        now = time.time() * 1000
        event = lambda title, start, **more: {"title": title, "start": now + start * 60000, "end": now + (start + 30) * 60000, "allDay": False, "calendar": "Work", "location": "", **more}      # noqa: E731
        with FakePhoneBox() as box, mock.patch.object(meetings, "LINKS", self.path / "links.json"):
            from dekko_helper.common import Agent
            box.calendar = {"events": [event("Over", -90), event("Soon", 1, location="https://zoom.us/j/7"), event("Later", 300), event("Private", 20, calendar="Home")]}
            config = {"clock": "24h", "meetings": {"calendars": [{"name": "Studio", "include": ["work"]}], "minutesBefore": 2, "links": []}}
            reader = meetings.Meetings(config, Agent(box.address))
            shown, popup = reader.read()
            self.assertEqual([(row["title"], row["calendar"], row.get("join")) for row in shown["events"]], [("Soon", "Studio", "Zoom"), ("Later", "Studio", None)])
            self.assertEqual((popup["title"], popup["joinLabel"]), ("Soon", "Join Zoom"))
            self.assertNotIn("zoom.us", json.dumps([shown, popup]), "a link went to the phone")
            self.assertEqual(json.loads((self.path / "links.json").read_text()), {str(popup["join"]): "https://zoom.us/j/7"})
            self.assertIsNone(reader.read()[1], "announced twice")

    def test_a_slow_calendar_holds_up_nothing(self):
        config = {"clock": "24h", "meetings": {"calendars": [], "minutesBefore": 2, "links": []}}
        agent = mock.Mock(json=lambda path: {"calendars": [{"url": "https://slow.example.com/a.ics"}]})
        reader, start = meetings.Meetings(config, agent), time.monotonic()

        def hang(*_, **__):
            time.sleep(3)
            raise OSError
        with mock.patch("urllib.request.urlopen", side_effect=hang):
            reader._read_feeds()
            self.assertLess(time.monotonic() - start, 2)

    def test_recorders(self):
        tools = self.path / "bin"
        self.write("bin/pactl", "#!/bin/sh\necho speakers\n").chmod(0o755)
        self.write("bin/wf-recorder", "").chmod(0o755)
        with mock.patch.dict(os.environ, {"PATH": str(tools)}):
            self.assertEqual(system.recorder("a.mp4", False, "DP-1"), ["wf-recorder", "-o", "DP-1", "--audio=speakers.monitor", "-f", "a.mp4"])
            self.assertEqual(system.recorder("a.mp4", True, None), ["wf-recorder", "-a", "-f", "a.mp4"])
            self.write("bin/gpu-screen-recorder", "").chmod(0o755)
            self.assertEqual(system.recorder("a.mp4", False, None)[:3], ["gpu-screen-recorder", "-w", "screen"])

    def test_messages_on_the_bus(self):
        sent = bus.pack(bus.CALL, 7, {bus.PATH: "/dekko", bus.MEMBER: "changed", bus.ANSWERS: 3}, ["Ä letter", ""])
        for size in range(len(sent)):
            self.assertEqual(bus.unpack(sent[:size]), (None, sent[:size]), size)
        message, rest = bus.unpack(sent + b"more")
        self.assertEqual((message.kind, message.serial, message.values, rest), (bus.CALL, 7, ["Ä letter", ""], b"more"))
        self.assertEqual(message.fields, {bus.PATH: "/dekko", bus.MEMBER: "changed", bus.ANSWERS: 3, bus.SIGNATURE: "ss"})
        self.assertEqual(bus.unpack(bus.pack(bus.CALL, 1, {}, [7, bus.Long(5_000_000_000), "x"]))[0].values, [7, 5_000_000_000, "x"])
        self.assertEqual(bus.pack(bus.CALL, 1, {}, ["x", True])[-16:], b"\1\0\0\0x\0" + b"\1b\0" + b"\0\0\0" + b"\1\0\0\0", "a yes, with its type in front")
        body = b"\0\0\0\1\0\0\0\2\0\0\0\3one\0"      # from a computer that writes numbers the other way round, with a yes in front
        fields = b"\x08\x01g\x00\x03bus\x00"
        self.assertEqual(bus.unpack(b"B\2\1\1" + len(body).to_bytes(4, "big") + b"\0\0\0\5" + len(fields).to_bytes(4, "big") + fields + b"\0" * (-len(fields) % 8) + body)[0].values, [True, 2, "one"])
        for wrong in (b"x" * 40, b"l\1\0\1" + b"\xff" * 40, b"l\1\0\1" + b"\0" * 4 + b"\1\0\0\0" + b"\x08\0\0\0" + b"\1\1v\0" + b"\0" * 8):
            with self.assertRaises(ConnectionError):
                bus.unpack(wrong)
        for types in ("z", "()", "a()"):      # the last would never end
            with self.assertRaises(ConnectionError, msg=types):
                bus._Reader(b"\4\0\0\0" + b"\0" * 8, 0, "<").all(types)

    def test_everything_a_message_can_hold(self):
        message, rest = bus.unpack(NOTIFY + b"more")
        hints = {"urgency": 1, "image-data": (2, 1, 6, False, 8, 3, b"\1\2\3\4\5\6"), "x": (1.5, {"a": ["b"]}), "desktop-entry": "org.telegram.desktop", "sender-pid": 4242}
        self.assertEqual((message.values, rest), (["Telegram Desktop", 0, "", "Maria", "Lunch?", ["default", "Open"], hints, -1], b"more"))
        self.assertEqual(bus.unpack(bus.pack(bus.CALL, 1, {}, [[], 7, ["a", ""], "x", True]))[0].values, [[], 7, ["a", ""], "x", True])

    def test_a_list_on_the_bus(self):
        body = bus.pack(bus.CALL, 1, {}, [["a rule", "b"], 0])
        self.assertTrue(body.endswith(b"\x12\0\0\0" + b"\6\0\0\0a rule\0" + b"\0" + b"\1\0\0\0b\0" + b"\0\0" + b"\0\0\0\0"), body)
        self.assertIn(b"asu", body)

    def test_notifications(self):
        class Bus(FakeBus):
            said = []

            def asks(self, link, name, message):
                member = message.fields[bus.MEMBER]
                self.said.append(member)
                if member == "BecomeMonitor":
                    self.rules = message.values[0]
                self.answer(link, message, *([name] if member == "Hello" else []))

            def pass_on(self, data):
                """To whoever asked for this kind of message."""
                fields = bus.unpack(data)[0].fields
                if any(f"interface='{fields[bus.INTERFACE]}',member='{fields[bus.MEMBER]}'" in rule for rule in self.rules):
                    for link in self.links.values():
                        link.sendall(data)

            def notify(self, *notice, interface="org.freedesktop.Notifications", member="Notify"):
                self.pass_on(bus.pack(bus.CALL, 9, {bus.SENDER: ":1.9", bus.MEMBER: member, bus.INTERFACE: interface}, notice))

        there = Bus(self.path)
        self.addCleanup(there.close)
        with mock.patch.dict(os.environ, {"DBUS_SESSION_BUS_ADDRESS": f"unix:path={self.path}/bus"}):
            listener, heard = linux_notices.Listener(), []
            self.addCleanup(listener.close)
            listener.bus.link.settimeout(5)
            there.notify("Slack", 0, "", "Maria", "Lunch?", [])
            there.notify("Slack", 0, "", "Your code", 482913, [])      # any program may send nonsense, and Dekko goes on
            there.notify(7, 0, "", "Maria", "Lunch?", [])
            there.notify("org.example.App", "chat-1", "Maria", interface="org.gtk.Notifications", member="AddNotification")
            there.notify("Files", 7, "", "Copying", "40 %", ["default", "Open"])
            there.pass_on(NOTIFY)
            there.pass_on(GTK_NOTIFY)
            while len(heard) < 4:
                heard += listener.read()
            self.assertEqual(heard, [("Slack", "Maria", "Lunch?", False, ""), ("Files", "Copying", "40 %", True, ""), ("Telegram Desktop", "Maria", "Lunch?", False, "org.telegram.desktop"),
                                     ("", "Maria", "Lunch?", False, "org.gnome.Calculator")])
            self.assertEqual((there.said, there.answers), (["Hello", "BecomeMonitor"], []), "whoever listens there may not say a word")
            there.close()
            with self.assertRaises(OSError):
                listener.read()

    def test_where_the_bus_is(self):
        link = socket.socket(socket.AF_UNIX)
        link.bind(str(self.path / "a bus"))
        link.listen()
        self.addCleanup(link.close)
        for address in (f"unix:path={self.path}/a%20bus", f"tcp:host=x,port=1;unix:path=/none;unix:guid=1,path={self.path}/a%20bus,x=1"):
            bus.Bus._connect(address).close()
        for address in ("", "unix:path=/none", "tcp:host=x,port=1"):
            with self.assertRaises(OSError):
                bus.Bus._connect(address)

    def test_the_picture_of_an_app_and_not_its_sign_in_the_panel(self):
        for file in ("breeze/status/24/chat.svg", "breeze/status/22/chat.svg", "breeze/apps/24@2x/chat.svg", "breeze/apps/48/chat.svg", "breeze/status/24/mail.svg",
                     "hicolor/128x128/apps/mail.png", "hicolor/scalable/apps/mail.svg", "hicolor/32x32/apps/mail.png", "breeze/status/24/only.svg", "hicolor/16x16/apps/tiny.png",
                     "breeze/apps/symbolic/line.svg"):
            self.write("icons/" + file, "")
        with mock.patch.object(pictures, "_icon_folders", lambda: [self.path / "icons"]), mock.patch.object(pictures, "_theme", lambda: ["breeze", "hicolor"]), \
                mock.patch.object(apps, "data_folders", list):
            found = {name: pictures.find_icon(name) for name in ("chat", "mail", "only", "tiny", "line", "none")}
        self.assertEqual({name: path and str(path.relative_to(self.path / "icons")) for name, path in found.items()}, {
            "chat": "breeze/apps/48/chat.svg", "mail": "hicolor/scalable/apps/mail.svg", "only": "breeze/status/24/only.svg", "tiny": None, "line": None, "none": None})

    def test_the_icon_theme_of_each_desktop(self):
        for theme in ("own", "gnomes", "breeze", "breeze-dark"):
            self.write(f"data/icons/{theme}/index.theme", "[Icon Theme]\nInherits=hicolor\n")
        gnome, cinnamon, mate = "org.gnome.desktop.interface icon-theme", "org.cinnamon.desktop.interface icon-theme", "org.mate.interface icon-theme"
        xfce = ["xfconf-query", "-c", "xsettings", "-p", "/Net/IconThemeName"]
        for desktop, settings, files, themes in (("GNOME", {gnome: "'gnomes'"}, {}, ["gnomes"]), ("X-Cinnamon", {gnome: "'gnomes'", cinnamon: "'own'"}, {}, ["own", "gnomes"]), ("MATE", {gnome: "'gnomes'", mate: "'own'"}, {}, ["own", "gnomes"]),
                                                 ("XFCE", {gnome: "'gnomes'"}, {}, ["own", "gnomes"]), ("KDE", {gnome: "'gnomes'"}, {}, ["breeze", "gnomes"]),
                                                 ("KDE", {}, {"kdedefaults/kdeglobals": "breeze-dark"}, ["breeze-dark"]), ("KDE", {}, {"kdeglobals": "own", "kdedefaults/kdeglobals": "breeze-dark"}, ["own"])):
            for name in ("kdeglobals", "kdedefaults/kdeglobals"):
                self.write("config/" + name, f"[Icons]\nTheme={files[name]}\n" if name in files else "")
            said = {("gsettings", "get", *setting.split()): value + "\n" for setting, value in settings.items()}
            with mock.patch.dict(os.environ, {"XDG_CURRENT_DESKTOP": desktop}), mock.patch.object(pictures, "output", lambda words, said=said, desktop=desktop: "own\n" if words == xfce and desktop == "XFCE" else said.get(tuple(words))):
                self.assertEqual(pictures._theme(), [*themes, "hicolor"], desktop)

    def test_a_large_icon_is_left_out_where_nothing_can_make_it_smaller(self):
        def helper(words, **_):
            Path(words[3]).write_bytes(b"x" * (icons.MAX_PICTURE + 1))
            return mock.Mock(returncode=0)
        item = {"id": "big", "name": "Big", "app": "Big", "icon": None, "glyph": None, "colours": None}
        with mock.patch.object(icons.subprocess, "run", side_effect=helper):
            self.assertEqual(icons.picture(item, ["helper"])["letter"], "B")

    def test_who_listens(self):
        answers = {"sources": SOURCES, "source-outputs": RECORDERS}
        with mock.patch.object(live, "_list", answers.get):
            self.assertEqual(live.microphone([]), {"microphone": ["Meet"], "muted": False, "canMute": True})
            self.assertEqual(live.microphone(["CHROM"]), {"microphone": [], "muted": False, "canMute": False})

    def test_who_has_the_camera(self):
        (self.path / "proc/42/fd").mkdir(parents=True)
        (self.path / "proc/42/fd/3").symlink_to("/dev/null")
        cameras = self.write("dev/video0", "").parent
        self.assertFalse(live.camera_runs(self.path / "proc", self.path / "none", cameras))
        (self.path / "proc/42/fd/4").symlink_to("/dev/video0")
        self.assertTrue(live.camera_runs(self.path / "proc", self.path / "none", cameras))
        self.assertFalse(live.camera_runs(self.path / "proc", self.path / "none", self.path / "bin"))      # without a camera nobody is looked for
        self.assertFalse(live.camera_runs(self.path / "proc", self.write("count", "0\n")))      # the kernel's own count is asked first

    def test_sound_kinds(self):
        self.assertEqual([sound._kind(sink) for sink in SINKS], ["laptop", "headphones", "monitor", "speaker"])

    def test_covers_of_covers_are_left_alone(self):
        self.assertEqual(covers._plain("Paper Planets (Official Video) [HD]"), "paperplanets")
        songs = [{"trackName": "Slow Tide", "artistName": "Someone Else", "artworkUrl100": "https://x/other/100x100bb.jpg", "trackTimeMillis": 999000},
                 {"trackName": "Slow Tide", "artistName": "The Quiet Meridian", "artworkUrl100": "https://x/right/100x100bb.jpg", "trackTimeMillis": 214000}]
        with mock.patch("urllib.request.urlopen", lambda *_, **__: io.BytesIO(json.dumps({"results": songs}).encode())):
            self.assertEqual(covers.search("Slow Tide", "The Quiet Meridian", 214000, "US"), "https://x/right/600x600bb.jpg")
            self.assertIsNone(covers.search("Slow Tide", "Nobody", 1000, "US"))


if __name__ == "__main__":
    unittest.main()
