"""Dekko for Windows the way a user gets it: install.ps1 with this folder as its source, into a home of its own, against a
stand-in for PhoneBox. It also writes what an app writes when it is installed, such as an entry in the Start menu's list and on the
PATH, and takes that away again. So it runs only where nobody minds: on GitHub, or with CI=1 set."""
import array
import base64
import copy
import ctypes
import io
import json
import os
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import zipfile
from functools import cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from helpers import ROOT, THEIRS, until
from phonebox import FakePhoneBox
from releases import Maker

from dekko import __version__ as NOW

WINDOWS = sys.platform == "win32"
if WINDOWS:
    import winreg

    sys.path.insert(0, str(ROOT / "helper"))
    from dekko import windows
    from dekko_helper import notices
    from dekko_helper.common import is_ours
    from dekko_helper.windows import api, apps, desktop, live, pictures, programs, recorder, sound, system, theme, trust

TODAY = time.strftime("%Y-%m-%d")
NOTE = f"# House\r\n\r\n- [ ] Pay rent 🔁 every month 📅 {TODAY}\r\n- [ ] Call the bank\r\n"
CHOSEN = {"theme": "desktop", "stopwatch": {"enabled": True, "names": ["Writing"]}, "tasks": {"enabled": True, "from": "notes", "notes": "~/My notes"}, "recorder": {"enabled": True, "folder": "~/My films"}, "meetings": {"enabled": False},
          "standby": {"whenAway": 1}, "notifications": {"enabled": True, "apps": ["character map"]}, "shortcuts": {"dock": [], "grid": [
              {"name": "Letters", "app": os.path.expandvars(r"%SystemRoot%\System32\charmap.exe")}, {"name": "Papers", "path": "~/My notes"}, {"name": "Long", "run": "echo begun & ping -n 60 127.0.0.1"},
              {"name": "Good", "run": "echo \"%USERPROFILE%\"> \"%TEMP%\\it ran.txt\""}, {"name": "Bad", "run": "echo no such thing 1>&2 & exit 3"}, {"name": "Gone", "app": "No Such App"}]}}


@unittest.skipUnless(WINDOWS and os.environ.get("CI"), "installs Dekko on a Windows computer that is there for that")
class Windows(unittest.TestCase):
    """One computer for all of them, in the order of their names: it takes a while to install."""

    @classmethod
    def setUpClass(cls):
        cls.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        cls.addClassCleanup(cls.box.__exit__)
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        cls.addClassCleanup(folder.cleanup)
        cls.home = Path(folder.name).resolve() / "Zoë & Max (Müller)"      # spaces, letters beyond ASCII, and what cmd has a meaning for
        cls.local, cls.roaming, cls.temp = (cls.home / "AppData" / name for name in ("Local", "Roaming", "Temp"))
        for place in (cls.local, cls.roaming, cls.temp, cls.home / "My notes"):
            place.mkdir(parents=True)
        (cls.home / "My notes/Home.md").write_bytes(NOTE.encode())
        cls.env = {**os.environ, "USERPROFILE": str(cls.home), "LOCALAPPDATA": str(cls.local), "APPDATA": str(cls.roaming), "TEMP": str(cls.temp), "TMP": str(cls.temp),
                   "DEKKO_NO_OPEN": "1", "PSModulePath": f"{cls.powershell_7(folder.name)};{os.environ.get('PSModulePath', '')}"}
        cls.path_before = registry("Environment", "Path")
        cls.maker, cls.releases, cls.source = Maker(), Path(folder.name) / "releases", Path(folder.name) / "source"
        cls.releases.mkdir()
        github = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(cls.releases)))
        threading.Thread(target=github.serve_forever, daemon=True).start()
        cls.addClassCleanup(github.server_close)
        cls.addClassCleanup(github.shutdown)
        cls.env["DEKKO_RELEASES"] = f"http://127.0.0.1:{github.server_port}"
        shutil.copytree(ROOT, cls.source, ignore=shutil.ignore_patterns(".git", "node_modules", "build", "media", "site", "tests", "__pycache__"))
        (cls.source / "src/dekko/release.pub").write_text(cls.maker.line)
        cls.publish(NOW)
        cls.first = cls.powershell(ROOT / "install.ps1")
        cls.addClassCleanup(cls.dekko, "uninstall", "--without-phonebox")

    @classmethod
    def publish(cls, version, **changes):
        """A release of what is in `source`, with these files changed."""
        for name, text in {"src/dekko/__init__.py": f'__version__ = "{version}"\n', **changes}.items():
            (cls.source / name).write_text(text, encoding="utf-8")
        pack = io.BytesIO()
        with zipfile.ZipFile(pack, "w", zipfile.ZIP_DEFLATED) as archive:
            for file in cls.source.rglob("*"):
                archive.write(file, Path(f"dekko-{version}", file.relative_to(cls.source)))
        return cls.maker.publish(cls.releases, version, archive=pack.getvalue())

    @classmethod
    def powershell(cls, script, **more):
        return subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script)], env={**cls.env, **more}, capture_output=True, timeout=180)

    @staticmethod
    def powershell_7(folder):
        """What the terminal of somebody with PowerShell 7 hands on: modules that Windows' own PowerShell cannot load."""
        utility = Path(folder, "PowerShell 7", "Microsoft.PowerShell.Utility")
        utility.mkdir(parents=True)
        (utility / "Microsoft.PowerShell.Utility.psd1").write_text(
            "@{ ModuleVersion='7.0.0.0'; GUID='1da87e53-152b-403e-98dc-74d7b4d63d59'; CompatiblePSEditions=@('Core'); PowerShellVersion='7.0'; CmdletsToExport=@('Write-Host'); FunctionsToExport=@('Get-FileHash') }")
        return utility.parent

    @classmethod
    def dekko(cls, *words):
        command = " ".join([f'"{cls.local / "Dekko/bin/dekko.cmd"}"', *words])
        done = subprocess.run(f'cmd.exe /d /s /c "{command}"', env=cls.env, capture_output=True, timeout=120)
        cls.said = (done.stdout + done.stderr).decode("utf-8", "replace").replace("\r", "")
        return done.returncode

    def config(self, value):
        (self.roaming / "Dekko/config.json").write_text(json.dumps({"phonebox": self.box.address, **value}), encoding="utf-8")

    def tap(self, id, value=None):
        """Starts what PhoneBox would start. (Without a number PhoneBox has Windows' shell start it, which gives no answer.)"""
        item = next(item for item in self.box.settings["shortcuts"] if item["id"] == "dekko-" + id)
        self.assertEqual("value" in item, value is not None, item)
        program = re.sub("^~/", lambda _: str(self.home) + "/", item["cmd"])
        return subprocess.run(f'"{program}" ' + item["args"].replace("{value}", str(value)), env=self.env, timeout=30).returncode

    def pushed(self, key):
        return self.box.pushed.get("dekko-" + key, {}).get("data")

    def test_1_is_there_like_any_other_app(self):
        self.assertTrue((self.local / "Dekko/app").exists(), self.first.stdout + self.first.stderr)
        self.assertEqual(sorted(place.name for place in (self.local / "Dekko").iterdir() if not place.name.startswith("python-")), ["app", "bin"], "the download is gone")
        self.assertTrue((self.roaming / r"Microsoft\Windows\Start Menu\Programs\Dekko.lnk").exists())
        self.assertIn(str(self.local / r"Dekko\bin"), registry("Environment", "Path").split(";"))
        self.assertEqual(registry(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Dekko", "DisplayName"), "Dekko")
        self.assertEqual(self.dekko("--version"), 0, self.said)
        self.assertRegex(self.said, r"^\d+\.\d+\.\d+$")
        self.assertEqual(self.dekko("nonsense"), 1)
        self.assertEqual(self.dekko("demo", "--build-only"), 0, self.said)

    def test_2_makes_a_first_config(self):
        self.assertEqual(self.dekko("install"), 0, self.said)
        made = json.loads((self.roaming / "Dekko/config.json").read_text(encoding="utf-8"))
        self.assertEqual(sorted(made["shortcuts"]), ["dock", "grid"])      # what is in them Windows tells only in a real home: see Parts
        self.assertEqual(self.box.asked, [])

    def test_3_installs(self):
        self.config(CHOSEN)
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 3_600_000}]
        self.assertEqual(self.dekko("install", "--dry-run"), 0, self.said)
        self.assertEqual(self.box.settings, THEIRS)
        self.assertEqual(self.dekko("install"), 0, self.said)
        self.assertIn("no app called “No Such App” on this PC", self.said)
        everything = json.dumps(self.box.settings, ensure_ascii=False)
        self.assertNotIn(self.home.name, everything, "PhoneBox's settings hold no name")
        self.assertNotIn("no such thing", everything, "nor what a shortcut runs")
        self.assertEqual(self.dekko("status"), 0, self.said)
        for name in ("Tasks", "Watcher", "Stopwatch"):
            self.assertIn(name + ": running", self.said)
        self.assertIn("keep", registry(r"Software\Microsoft\Windows\CurrentVersion\Run", "Dekko"))

    def test_4_tells_the_phone(self):
        self.assertTrue(until(lambda: all(self.pushed(key) is not None for key in ("running", "outputs", "locked", "live", "theme", "tasks")), 20), self.box.pushed)
        self.assertRegex(self.pushed("theme")["background"], "^#[0-9a-f]{6}$")
        self.assertIsInstance(self.pushed("locked"), bool)
        self.assertEqual([task["text"] for task in self.pushed("tasks")["today"]], ["Pay rent"])

    def test_5_taps(self):
        self.assertEqual(self.tap("open-good"), 0)
        self.assertTrue(until(lambda: self.pushed("ran") == {"id": "good", "ok": True}), self.pushed("ran"))
        self.assertIn(self.home.name, (self.temp / "it ran.txt").read_text(encoding="oem"))
        self.tap("open-bad")
        self.assertTrue(until(lambda: self.pushed("ran") == {"id": "bad", "ok": False}), self.pushed("ran"))
        self.assertIn("no such thing", (self.local / "Dekko/data/state/run-bad.log").read_text(encoding="oem"))
        self.tap("open-long")
        self.assertTrue(until(lambda: "long" in self.pushed("running")), "it does not show as running")
        self.tap("open-long")      # a second tap starts no second one
        self.assertEqual(len(pings()), 1)
        self.tap("close-long")
        self.assertEqual(pings(), [])
        self.assertTrue(until(lambda: "long" not in self.pushed("running")))
        self.assertEqual(self.pushed("ran"), {"id": "bad", "ok": False}, "a stopped command neither worked nor failed")
        for words in (["volume", 30], ["output", 1], ["refresh"]):      # also on a computer without loudspeakers
            self.assertEqual(self.tap(*words), 0, words)

    def test_5_a_hotkey(self):
        python = next((self.local / "Dekko").glob("python-*/python.exe"))      # as in docs/TROUBLESHOOTING.md
        self.assertEqual(subprocess.run([str(python), "-m", "dekko_helper", "page", "music"], env=self.env, timeout=30).returncode, 0)
        self.assertEqual(self.pushed("go")["to"], "music")
        self.assertIn(("POST", "/api/goto/dekko-music?countdown=0"), self.box.asked, "at once, without the three seconds PhoneBox counts down otherwise")

    def test_5_the_screen(self):
        if not can_film():
            self.skipTest("this Windows gives no pictures of its screen, or has no encoder")
        self.assertEqual(self.tap("record"), 0)
        said = (self.local / "Dekko/data/state/recorder.log").read_text(encoding="utf-8")
        self.assertEqual(self.pushed("recording")["on"], True, said)
        time.sleep(2)
        self.assertEqual(self.tap("record"), 0)
        self.assertEqual(self.pushed("recording"), {"on": False, "saved": True}, said)
        film, = (self.home / "My films").glob("Recording *.mp4")
        tracks = tracks_of(film)
        self.assertEqual(sorted(tracks), ["soun", "vide"])
        self.assertGreater(tracks["vide"]["long"], 1.8)
        self.assertAlmostEqual(tracks["vide"]["long"], tracks["soun"]["long"], delta=.15)
        self.assertAlmostEqual(tracks["vide"]["many"] / tracks["vide"]["long"], 30, delta=1)
        self.assertFalse(tracks["vide"]["reordered"], "players would show each picture later than its sound")

    def test_6_tasks(self):
        rent = self.pushed("tasks")["today"][0]["n"]
        self.tap("task-done", rent)
        self.assertTrue(until(lambda: self.pushed("tasks")["today"] == []))
        lines = (self.home / "My notes/Home.md").read_bytes().decode().split("\r\n")
        self.assertEqual(lines[3], f"- [x] Pay rent 🔁 every month 📅 {TODAY} ✅ {TODAY}")
        self.assertRegex(lines[2], r"^- \[ \] Pay rent 🔁 every month 📅 ")

    def test_6_the_stopwatch(self):
        shown = lambda: (self.pushed("stopwatch") or {}).get("state")
        self.assertTrue(until(lambda: shown() == "idle"), self.pushed("stopwatch"))
        self.tap("stopwatch-name", 1)
        self.assertTrue(until(lambda: shown() == "running"), self.pushed("stopwatch"))
        self.assertEqual(self.pushed("stopwatch")["name"], "Writing")
        file = self.local / "Dekko/data/state/stopwatch.json"
        state = json.loads(file.read_text(encoding="utf-8"))
        state["session"]["since"] -= 600      # nobody waits that long: it began ten minutes ago
        file.write_text(json.dumps(state), encoding="utf-8")
        time.sleep(11)      # its service looks every ten seconds, and must not take this for something to end
        self.tap("stopwatch-finish")
        self.assertTrue(until(lambda: shown() == "idle"), self.pushed("stopwatch"))
        self.assertIn(10, (sum(self.pushed("stopwatch")["days"]), self.pushed("stopwatch")["undo"]["minutes"]))
        self.assertRegex((self.roaming / "Dekko/stopwatch.csv").read_text(encoding="utf-8-sig"), r"^from,to,minutes,name\n.+Writing\n$")
        said = (self.local / "Dekko/data/state/stopwatch.log").read_text(encoding="utf-8")
        self.assertEqual(said, "")

    def test_7_settings_page(self):
        python = next((self.local / "Dekko").glob("python-*/python.exe"))
        program = subprocess.Popen([str(python), "-u", str(self.local / "Dekko/app/dekko"), "settings", "--no-open"], env=self.env, stdout=subprocess.PIPE, encoding="utf-8")
        try:
            address, key = re.search(r"(http://\S+/)#(\S+)", program.stdout.readline()).groups()
            request = urllib.request.Request(address + "api/state", b"{}", {"X-Dekko-Key": key, "Content-Type": "application/json"})
            with urllib.request.urlopen(request, timeout=30) as answer:
                state = json.load(answer)
            self.assertEqual((state["computer"], state["linux"]), ("PC", True))      # the page asks for `linux` where it means: not a Mac
            self.assertEqual(state["file"], str(self.roaming / "Dekko" / "config.json"))
            with self.assertRaises(urllib.error.HTTPError) as refused:
                urllib.request.urlopen(urllib.request.Request(address + "api/state", b"{" + b" " * 3_000_000 + b"}"), timeout=30)      # Windows cuts the line of somebody it has not heard out
            refused.exception.close()
        finally:
            program.terminate()
            program.communicate()

    def test_7_windows(self):
        def mine():
            return [window for window in desktop.find().windows() if window.kind.lower().endswith("charmap.exe")]
        if mine():
            self.skipTest("somebody has the Character Map open")
        self.assertEqual(self.tap("open-letters"), 0)
        self.assertTrue(until(mine, 20), f"no window came, only {[tuple(window) for window in desktop.find().windows()]}")
        self.assertTrue(until(lambda: "letters" in self.pushed("running")), self.pushed("running"))
        self.assertNotEqual(self.tap("session", mine()[0].process), 0, "PhoneBox lists no such session")
        self.box.sessions = [{"id": "a", "pid": mine()[0].process, "title": "letters"}]
        self.assertEqual(self.tap("session", mine()[0].process), 0)
        self.tap("close-letters")
        self.assertTrue(until(lambda: not mine(), 10), "it is still open")
        self.assertTrue(until(lambda: "letters" not in self.pushed("running")))
        # and as the app a notification came from, which a second tap leaves in front. The Start menu of this home does not have it
        program, explorer = os.path.expandvars(r"%SystemRoot%\System32\charmap.exe"), apps.find("File Explorer")
        letters = apps.App(program, "Character Map", program)
        (self.local / "Dekko/data/state" / apps.KNOWN.name).write_text(json.dumps([[app.id, app.name, app.target] for app in (letters, explorer)]), encoding="utf-8")
        self.assertEqual(self.tap("notice", notices.number(letters)), 0)
        self.assertTrue(until(mine, 20), "it did not start")
        for _ in range(2):
            self.assertEqual(self.tap("notice", notices.number(letters)), 0)
            self.assertTrue(until(lambda: mine()[0].front), "it is not in front")
        self.assertNotEqual(self.tap("notice", notices.number(explorer)), 0, "the phone may not hear from that one")
        self.tap("close-letters")
        self.assertTrue(until(lambda: not mine(), 10), "it is still open")

    def test_8_updates(self):
        older, used = (self.local / "Dekko" / name for name in ("python-3.14.0", "python-3.14.1"))
        for folder in (older, used):
            folder.mkdir()
            (folder / "python.exe").write_bytes(b"")
        with open(used / "python.exe", "rb"):
            self.assertEqual(self.dekko("install"), 0, self.said)
        self.assertEqual((older.exists(), used.exists()), (False, True), "one that still runs stays")
        self.assertEqual(self.dekko("update"), 0, self.said)
        self.assertIn(f"Dekko {NOW} is the newest version.", self.said)

        pages = (self.source / "src/dekko/pages.py").read_text(encoding="utf-8")
        self.publish("97.0.0", **{"src/dekko/pages.py": "raise SystemExit('this one does not start')\n"})
        self.assertEqual(self.dekko("update", "--check"), 0, self.said)
        self.assertIn("Dekko 97.0.0 came out on", self.said)
        self.assertEqual(self.dekko("update", "<", "nul"), 1, self.said)
        self.assertIn("needs your yes", self.said)
        self.assertRuns(NOW)
        with open(self.local / "Dekko/app/README.md", "rb"):      # somebody has the folder in use: what is there stays whole
            self.assertEqual(self.dekko("update", "--yes"), 1, self.said)
        self.assertRuns(NOW)
        self.assertEqual(self.dekko("update", "--yes"), 1, self.said)
        self.assertIn("The version from before is back.", self.said)
        self.assertRuns(NOW)
        self.publish("98.0.0", **{"src/dekko/pages.py": pages + "\n\ndef build_pages(*_):\n    raise SystemExit('this one does not install')\n"})
        self.assertEqual(self.dekko("update", "--yes"), 1, self.said)
        self.assertIn(f"Nothing is different from before: Dekko {NOW} runs.", self.said)
        self.assertRuns(NOW)

        file = self.releases / "download/v98.0.0/dekko-98.0.0.zip"
        file.write_bytes(file.read_bytes()[:-1] + b"x")
        self.assertEqual(self.dekko("update", "--yes"), 1, self.said)
        self.assertIn("is not the one that was signed", self.said)
        self.assertRuns(NOW)

        self.publish("99.0.0", **{"src/dekko/pages.py": pages})
        self.assertEqual(self.dekko("update", "--yes"), 0, self.said)
        self.assertRuns("99.0.0")
        self.assertEqual(self.dekko("rollback", "--yes"), 0, self.said)
        self.assertIn(f"Dekko {NOW} is back.", self.said)
        self.assertRuns(NOW)
        self.assertEqual(sorted(path.name for path in (self.local / "Dekko/data").iterdir() if path.name.startswith(("previous", "this"))), [])
        self.assertEqual(self.dekko("rollback", "--yes"), 1, self.said)

    def assertRuns(self, version):
        self.assertEqual(self.dekko("status"), 0, self.said)
        self.assertIn(f"Dekko {version}, installed: {version}", self.said)
        self.assertIn("Watcher: running", self.said)
        self.assertEqual(registry(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Dekko", "DisplayVersion"), version)

    def test_9_leaves_nothing(self):
        self.tap("open-long")
        self.assertTrue(until(pings))
        films = len(list(self.home.glob("My films/*")))
        if can_film():
            self.tap("record")
        self.assertEqual(self.dekko("uninstall"), 0, self.said)
        if can_film():
            self.assertEqual([sorted(tracks_of(film)) for film in self.home.glob("My films/*")], [["soun", "vide"]] * (films + 1), "a recording that runs is saved")
        self.assertEqual(pings(), [], "a command still runs that nothing on the phone could end")
        self.assertEqual([item for part in ("pages", "shortcuts", "rules") for item in self.box.settings[part] if item["id"].startswith("dekko-")], [])
        self.assertEqual(self.box.pushed, {})
        self.assertTrue(until(lambda: not (self.local / "Dekko").exists(), 15), list((self.local / "Dekko").glob("*")))
        self.assertEqual(registry("Environment", "Path"), self.path_before)
        for place, name in ((r"Software\Microsoft\Windows\CurrentVersion\Run", "Dekko"), (r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Dekko", "DisplayName")):
            self.assertIsNone(registry(place, name))
        self.assertFalse((self.roaming / r"Microsoft\Windows\Start Menu\Programs\Dekko.lnk").exists())
        self.assertTrue((self.roaming / "Dekko/config.json").exists(), "the config is the user's")
        self.assertTrue((self.roaming / "Dekko/stopwatch.csv").exists(), "and so are the times")


@unittest.skipUnless(WINDOWS, "asks Windows")
class Parts(unittest.TestCase):
    def test_apps(self):
        every = list(apps.everything())
        found = {app.name: app for app in every}      # some have the same name, such as the help files of the Windows Kits
        self.assertIn("File Explorer", found)
        self.assertEqual(apps.find("File Explorer").id, found["File Explorer"].id)
        named = next(app.key for app in found.values() if app.key.endswith(".exe"))
        self.assertEqual(apps.find(named).key, named)
        self.assertEqual(apps.find(named.removesuffix(".exe").upper()).key, named)
        self.assertTrue(apps.find(r"%SystemRoot%\System32\notepad.exe").target.lower().endswith(r"\system32\notepad.exe"))
        self.assertIsNone(apps.find("No Such App"))
        explorer = apps.by_name("file explorer")
        self.assertEqual((explorer.id, explorer.names), (found["File Explorer"].id, ["File Explorer"]))
        for path in (r"%SystemRoot%\System32\notepad.exe", os.path.expandvars(r"%SystemRoot%\System32\notepad.exe"), r"~\some.exe", "No Such App", ""):
            self.assertIsNone(apps.by_name(path), "a notification can say anything about the app it is from")
        self.assertEqual({app.id for app in apps.known()}, {app.id for app in every})

    def test_the_path_is_the_same_again(self):
        for before in ("", "a", "a;", "a;b", "a;b;", "a;;b", r"%X%\c;b;"):
            there = windows._with(before.split(";"), r"C:\D")
            self.assertEqual(there, windows._with(there, r"c:\d"), "never twice")
            self.assertEqual(";".join(folder for folder in there if folder != r"C:\D"), before)

    def test_the_language_and_the_clock_of_this_pc(self):
        tag, day24 = windows.ways()
        self.assertRegex(tag, "^[a-z]{2,3}(-|$)")
        self.assertEqual(day24, "H" in registry(r"Control Panel\International", "sShortTime"))

    def test_first_config_suits_the_computer(self):
        dock = windows.first_config()["shortcuts"]["dock"]
        self.assertEqual(dock[0], {"name": "File Explorer", "app": "File Explorer"})
        self.assertTrue(all(apps.find(item["app"]) for item in dock))

    def test_icons_and_covers(self):
        with tempfile.TemporaryDirectory() as folder:
            for source in ("File Explorer", str(ROOT), str(ROOT / "demo/logo.webp"), str(ROOT / "docs/media/logo.png"), str(ROOT / "dashboard/dekko.ico")):
                out = Path(folder, "icon.png")
                out.unlink(missing_ok=True)
                if not pictures.icon(source, out, 168) and source.endswith(".webp"):
                    continue      # a Windows Server has nothing that reads WebP
                self.assertEqual(out.read_bytes()[16:24], bytes((0, 0, 0, 168)) * 2)
        self.assertTrue(pictures.cover((ROOT / "docs/media/logo.png").read_bytes()).startswith("data:image/jpeg;base64,/9j/"))
        self.assertIsNone(pictures.cover(b"no picture"))

    def test_the_wallpaper(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ, {"APPDATA": folder}):
            own, shown, second = Path(folder, "own.png"), Path(folder, r"Microsoft\Windows\Themes\TranscodedWallpaper"), Path(folder, r"Microsoft\Windows\Themes\Transcoded_000")
            shown.parent.mkdir(parents=True)
            shutil.copyfile(ROOT / "docs/media/logo.png", own)
            with mock.patch.object(theme, "_value", return_value=str(own)):
                self.assertEqual(theme.wallpaper()[0], own)
                shutil.copyfile(own, shown)
                path, before = theme.wallpaper()
                self.assertEqual(path, shown, "what Windows really shows, in a kind it can read for sure")
                os.utime(shown, (1, 1))
                self.assertNotEqual(theme.wallpaper()[1], before)
                shutil.copyfile(own, second)
                self.assertEqual(theme.wallpaper()[0], second, "with several screens there is one for each")
            with mock.patch.object(theme, "_value", return_value=""):
                self.assertEqual(theme.wallpaper(), (None, None), "a plain colour, and the picture from before is still lying there")
            small = pictures.wallpaper(own)
            self.assertTrue(small.startswith("data:image/jpeg;base64,/9j/"))
            self.assertLessEqual(len(base64.b64decode(small.split(",")[1])), pictures.MOST_BYTES)
            own.write_text("no picture")
            self.assertIsNone(pictures.wallpaper(own))

    def test_asks_that_never_fail(self):
        self.assertIsInstance(sound.outputs([]), list)
        self.assertEqual(live.microphone([])["muted"], False)
        self.assertIsInstance(live.camera_runs(), bool)
        self.assertIn(system.quiet(), (True, False, None))
        self.assertIn("background", theme.read())
        self.assertTrue(system.screenshots().is_dir())

    def test_a_microphone_that_is_not_there_is_remembered(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(live, "MUTED", Path(folder, "muted.json")):
            live.MUTED.write_text('["a headset that was unplugged"]')
            live.unmute()
            self.assertEqual(live.muted(), ["a headset that was unplugged"])
            live.MUTED.write_text("[]")
            live.unmute()
            self.assertFalse(live.MUTED.exists())

    def test_two_sounds_in_one_film(self):
        with mock.patch.object(recorder.Source, "open"):
            source = recorder.Source(sound.OUT, 0)
        tone = lambda value, many: array.array("h", [value, value] * many)
        source.add(tone(5, 480), 2000)      # nothing played before
        source.add(tone(6, 480), 2483)      # clocks that differ a little
        source.add(tone(7, 2000), 1500)      # begins with what was there already
        given = source.give(4000)[::2]
        self.assertEqual([given.index(value) for value in (5, 6, 7)] + [given[3499], given[3500], len(given)], [2000, 2480, 2960, 7, 0, 4000])
        source.add(tone(8, 10), 100)      # older than what the film has: too late
        self.assertEqual(max(source.give(100)), 0)
        self.assertEqual(list(recorder.mix([array.array("h", [1, 30000, -30000]), array.array("h", [2, 9000, -9000])])), [3, 32767, -32768])

    def test_headphones_put_on_in_the_middle(self):
        """What is recorded is what is heard: the loudspeakers first, then nothing, then the headphones."""
        used = []
        class Device:
            def __init__(self, id):
                self.id, self.com = id, self
            def object(self, *_):
                return self
            def do(self, place, *_):
                used.append((self.id, {3: "asked", 10: "started", 11: "stopped"}[place]))
            def get(self, *_):
                return 0
        with mock.patch.object(sound, "current", lambda way: Device(now) if now else None):
            now = "speakers"
            source = recorder.Source(sound.OUT, 0)
            for now in ("speakers", None, "headphones", "headphones"):
                source.again = 0
                source.listen()
        self.assertEqual([one for one in used if one[1] != "asked"], [("speakers", "started"), ("speakers", "stopped"), ("headphones", "started")])

    def test_a_film_that_ends_at_once(self):
        """Also on a computer without any sound device."""
        if not can_film():
            self.skipTest("this Windows gives no pictures of its screen, or has no encoder")
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(sound, "current", lambda way: None):
            recorder.Recording(str(Path(folder, "short.mp4")), True).close()
            self.assertGreater(Path(folder, "short.mp4").stat().st_size, 1000)

    def test_the_file_is_whole_before_windows_signs_you_out(self):
        done = []
        farewell = recorder.Farewell(lambda: done.append(True))
        window = api.function("user32", "FindWindowW", ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_wchar_p)("STATIC", recorder.NAME)
        self.assertEqual(api.function("user32", "SendMessageW", ctypes.c_ssize_t, ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p)(window, 0x11, None, None), 1)
        self.assertEqual(done, [True])
        farewell.listen()
        api.function("user32", "DestroyWindow", ctypes.c_int, ctypes.c_void_p)(window)      # its answer goes away with `farewell`, and Windows would still ask

    def test_whose_phonebox_it_is(self):
        self.assertTrue(is_ours({}))
        self.assertTrue(is_ours({"configPath": __file__}))
        with mock.patch.object(Path, "stat", side_effect=PermissionError):
            self.assertFalse(is_ours({"configPath": r"C:\Users\other\AppData\Roaming\PhoneBox\config.json"}))

    def test_what_opens_a_note(self):
        self.assertTrue(programs.has_app("https"))
        self.assertFalse(programs.has_app(".nothing-opens-this"))
        with mock.patch.object(programs, "has_app", return_value=False), mock.patch.object(programs.subprocess, "Popen") as started, mock.patch.object(programs.os, "startfile") as opened:
            programs.show_task(r"obsidian://open?path=C%3A%5CMy%20notes%5CA%26B.md")
            self.assertEqual(started.call_args[0][0][1], r"C:\My notes\A&B.md")
            opened.assert_not_called()
        with mock.patch.object(programs, "has_app", return_value=True), mock.patch.object(programs.subprocess, "Popen") as started, mock.patch.object(programs.os, "startfile") as opened:
            programs.show_task(r"C:\My notes\run.bat")      # never started, whatever it is called
            opened.assert_not_called()
            self.assertIn("notepad.exe", started.call_args[0][0][0])

    def test_a_certificate_windows_has_not_fetched_yet(self):
        unknown = trust.urllib.error.URLError(ssl.SSLCertVerificationError(1, "unable to get local issuer certificate"))
        with mock.patch.object(trust.urllib.request, "urlopen", side_effect=[unknown, "there"]), mock.patch.object(trust.subprocess, "run") as went:
            self.assertEqual(trust.fetch(trust.urllib.request.Request("https://someone:secret@tasks.example.com/api?token=secret", headers={"Authorization": "secret"}), 5), "there")
        self.assertEqual(went.call_args[0][0][-1], "https://tasks.example.com/")
        self.assertNotIn("secret", str(went.call_args))
        with mock.patch.object(trust.urllib.request, "urlopen", side_effect=[unknown, unknown]), mock.patch.object(trust.subprocess, "run"), self.assertRaises(trust.urllib.error.URLError):
            trust.fetch("https://bad.example.com/", 5)


@cache
def can_film():
    """A Windows without a screen, or one for servers without its media part, cannot."""
    if not (WINDOWS and system.can_record()):
        return False
    api.function("ole32", "CoInitializeEx", ctypes.c_long, ctypes.c_void_p, ctypes.c_ulong)(None, 0)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        try:
            film = recorder.Recording(str(Path(folder, "try.mp4")), False)
            for _ in range(20):
                film.step()
                time.sleep(.02)
            film.close()
        except OSError as error:
            print("no film on this computer:", error, file=sys.stderr)
            return False
    return True


def boxes(data):
    """What an .mp4 is made of: (name, content), one after the other."""
    while data:
        size = int.from_bytes(data[:4], "big")
        begin = 8
        if size == 1:
            size, begin = int.from_bytes(data[8:16], "big"), 16
        yield data[4:8].decode("latin-1"), data[begin:size or len(data)]
        data = data[size or len(data):]


def tracks_of(film):
    found = {}
    for name, track in boxes(dict(boxes(film.read_bytes()))["moov"]):
        if name == "trak":
            media = dict(boxes(dict(boxes(track))["mdia"]))
            table = dict(boxes(dict(boxes(media["minf"]))["stbl"]))
            at = 20 if media["mdhd"][0] else 12
            rate = int.from_bytes(media["mdhd"][at:at + 4], "big")
            long = int.from_bytes(media["mdhd"][at + 4:at + (12 if media["mdhd"][0] else 8)], "big")
            shifts = {table["ctts"][i + 4:i + 8] for i in range(8, len(table["ctts"]), 8)} if "ctts" in table else set()
            found[media["hdlr"][8:12].decode()] = {"long": long / rate, "many": int.from_bytes(table["stsz"][8:12], "big"), "reordered": len(shifts) > 1}
    return found


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def registry(place, name):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, place) as key:
            return winreg.QueryValueEx(key, name)[0]
    except OSError:
        return None


def pings():
    """What the command "Long" started."""
    listed = subprocess.run(["powershell.exe", "-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='PING.EXE'\" | foreach CommandLine"], capture_output=True, text=True, timeout=30).stdout
    return [line for line in listed.splitlines() if "-n 60" in line]


if __name__ == "__main__":
    unittest.main()
