"""The real Swift tools, built and run against a fake PhoneBox. They only read this Mac: nothing is opened, played or
changed, and no browser is asked for its tabs."""
import base64
import json
import os
import platform
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from helpers import COMMANDS, ROOT, RunsCommands, until
from phonebox import FakePhoneBox

from dekko import config, mac

CHOSEN = {"browsers": ["No Such Browser"], "shortcuts": {"grid": [{"name": "Finder", "app": "Finder"}, {"name": "Gone", "app": "No Such App"}, *COMMANDS], "more": [{"name": "Second", "grid": [{"name": "Dock", "app": "Dock"}]}]}}


def build(folder, part, oldest):
    program = folder / part
    sources = [*(ROOT / "mac/shared").glob("*.swift"), *(ROOT / "mac" / part).glob("*.swift")]
    return program, subprocess.Popen(["swiftc", "-swift-version", "5", "-Onone", "-warnings-as-errors", "-target", f"{platform.machine()}-apple-macos{oldest}",
                                      "-o", str(program), *map(str, sources)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)


class Music(unittest.TestCase):
    def test_says_what_music_from_a_browser_needs_only_when_it_is_missing(self):
        """Without it the Music page stays empty while a browser plays, and says nothing about why."""
        def said(*there):
            found = lambda name, path=None: next((f"{folder}/{name}" for folder in (path or "/usr/bin").split(os.pathsep) if f"{folder}/{name}" in there), None)  # noqa: E731
            with mock.patch.object(platform, "system", lambda: "Darwin"), mock.patch.object(platform, "mac_ver", lambda: ("15.1", ("", "", ""), "arm64")), mock.patch.object(shutil, "which", found), \
                    mock.patch.dict(os.environ, {"PATH": "/usr/bin"}):
                return " ".join(mac.check({"recorder": {"enabled": False}}))
        self.assertIn("brew install nowplaying-cli", said("/usr/bin/swiftc"))
        self.assertEqual(said("/usr/bin/swiftc", "/usr/bin/nowplaying-cli"), "")
        self.assertEqual(said("/usr/bin/swiftc", "/opt/homebrew/bin/nowplaying-cli"), "", "Homebrew's folder is not on everybody's PATH")


class Ways(unittest.TestCase):
    def test_the_language_and_the_clock_of_this_mac(self):
        def told(said):
            with mock.patch.object(subprocess, "run", side_effect=said if isinstance(said, Exception) else None, return_value=None if isinstance(said, Exception) else mock.Mock(stdout=said)):
                return mac.ways()
        self.assertEqual(told("en-US h a\n"), ("en-US", False))
        self.assertEqual(told("de-DE HH 'Uhr'\n"), ("de-DE", True))
        self.assertEqual(told("zh-Hans-CN H时\n"), ("zh-Hans-CN", True))
        self.assertEqual(told("ko-KR a h시\n"), ("ko-KR", False))
        for nothing in ("", FileNotFoundError(), subprocess.TimeoutExpired("osascript", 5)):
            self.assertEqual(told(nothing), (None, None))

    @unittest.skipUnless(platform.system() == "Darwin", "needs a Mac")
    def test_a_real_one_says_both(self):
        tag, day24 = mac.ways()
        self.assertRegex(tag, "^[a-z]{2,3}(-|$)")
        self.assertIn(day24, (True, False))


@unittest.skipUnless(platform.system() == "Darwin", "needs a Mac")
class Uninstall(unittest.TestCase):
    def test_a_recording_is_ended_and_nothing_else_is(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(mac, "SHARE", Path(folder)):
            (Path(folder) / "state").mkdir()
            mac.end_recording()      # there is none
            for name, ends in (("dekko-recorder", True), ("something-else", False)):
                program = Path(folder, name)
                program.symlink_to("/bin/sleep")
                process = subprocess.Popen([str(program), "20"], preexec_fn=lambda: signal.signal(signal.SIGINT, signal.SIG_DFL))
                threading.Thread(target=process.wait, daemon=True).start()
                (Path(folder) / "state/recorder.pid").write_text(str(process.pid))
                mac.end_recording()
                self.assertEqual(until(lambda: process.poll() is not None, 1), ends, name)
                process.kill()


@unittest.skipUnless(platform.system() == "Darwin" and shutil.which("swiftc"), "needs a Mac with swiftc")
class MacTools(unittest.TestCase, RunsCommands):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.temporary.cleanup)
        cls.folder = Path(cls.temporary.name)
        jobs = [build(cls.folder, "helper", "14.0"), build(cls.folder, "meetings", "14.0"), build(cls.folder, "reminders", "14.0"), build(cls.folder, "recorder", "15.0")]
        for program, job in jobs:
            output, _ = job.communicate()
            if job.returncode:
                raise AssertionError(f"{program.name}:\n{output}")
        cls.helper = jobs[0][0]

    def test_which_tab_app_window_and_player(self):
        program = self.folder / "sites"
        sources = [*(ROOT / "mac/shared").glob("*.swift"), *(path for path in (ROOT / "mac/helper").glob("*.swift") if path.name != "main.swift"), ROOT / "tests/mac/main.swift"]
        subprocess.run(["swiftc", "-swift-version", "5", "-Onone", "-o", str(program), *map(str, sources)], check=True, capture_output=True)
        done = subprocess.run([str(program), str(ROOT / "tests/fakes/music.json")], capture_output=True, text=True, timeout=20)
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_what_a_tap_does_to_a_reminder(self):
        program = self.folder / "made-up"
        sources = [*(ROOT / "mac/shared").glob("*.swift"), ROOT / "mac/reminders/Reminders.swift", ROOT / "tests/mac/reminders/main.swift"]
        subprocess.run(["swiftc", "-swift-version", "5", "-Onone", "-o", str(program), *map(str, sources)], check=True, capture_output=True)
        for zone in ("UTC", "America/New_York", "Pacific/Auckland"):
            done = subprocess.run([str(program)], env={**os.environ, "TZ": zone}, capture_output=True, text=True, timeout=20)
            self.assertEqual(done.returncode, 0, f"{zone}: {done.stdout}{done.stderr}")

    def setUp(self):
        self.box = FakePhoneBox().__enter__()
        self.addCleanup(self.box.__exit__)
        self.home = Path(tempfile.mkdtemp(dir=self.folder))
        (self.home / "state").mkdir()
        chosen = config.check({**CHOSEN, "phonebox": self.box.address, "recorder": {"enabled": True}, "meetings": {"enabled": True, "calendars": [{"name": "A", "include": ["B"]}]}})
        (self.home / "config.json").write_text(json.dumps(chosen))
        self.env = {**os.environ, "DEKKO_HOME": str(self.home)}

    def test_the_end_of_a_long_log_stays(self):      # it says why a command failed. The helper looks every ten seconds
        chosen = json.loads((self.home / "config.json").read_text())
        long = "i=0; while [ $i -lt 60000 ]; do echo line $i " + "x" * 90 + "; i=$((i+1)); done; echo the end; sleep 14; echo and on"
        next(item for item in chosen["shortcuts"]["grid"] if item.get("run"))["run"] = long
        name = next(item["id"] for item in chosen["shortcuts"]["grid"] if item.get("run") == long)
        (self.home / "config.json").write_text(json.dumps(chosen))
        subprocess.run([str(self.helper), "run", name], env=self.env, timeout=40, check=False)
        text = (self.state / f"run-{name}.log").read_bytes()
        self.assertLess(len(text), 1_100_000)
        self.assertGreater(len(text), 900_000)
        self.assertTrue(text.startswith(b"line "), text[:40])
        self.assertTrue(text.endswith(b"x\nthe end\nand on\n"), text[-60:])
        self.assertNotIn(b"\0", text)

    def run_helper(self, *words):
        return subprocess.run([str(self.helper), *words], env=self.env, capture_output=True, text=True, timeout=20)

    @property
    def state(self):
        return self.home / "state"

    def act(self, *words):
        return self.run_helper(*words).returncode

    def pushed(self, key):
        return self.box.pushed.get("dekko-" + key, {}).get("data")

    def test_icon(self):
        out = self.home / "icon.png"
        self.assertEqual(self.run_helper("icon", "Finder", str(out), "168").returncode, 0)
        self.assertEqual(out.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(self.run_helper("icon", "No Such App", str(out), "168").returncode, 1)

    def test_a_picture_file_is_cut_to_its_edge(self):
        source, out = self.home / "big.icns", self.home / "icon.png"
        finder = "/System/Library/CoreServices/Finder.app/Contents/Resources/Finder.icns"
        source.write_bytes(Path(finder).read_bytes())
        self.assertEqual(self.run_helper("icon", str(source), str(out), "168").returncode, 0)
        size = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(out)], capture_output=True, text=True).stdout
        self.assertEqual(size.count("168"), 2, size)
        source.write_bytes(b"not a picture")
        self.assertEqual(self.run_helper("icon", str(source), str(out), "168").returncode, 1)

    def test_pages_and_media(self):
        self.assertEqual(self.run_helper("page", "standby").returncode, 0)
        self.assertEqual(self.pushed("go")["to"], "standby")
        self.assertIs(self.pushed("go").get("turn"), True, "no page of Dekko's is known to be on screen")
        self.assertIn(("POST", "/api/goto/dekko-shortcuts?countdown=0"), self.box.asked, "at once, without the three seconds PhoneBox counts down otherwise")
        self.box.asked.clear()
        self.run_helper("shown", "41")      # Music before, Tasks now
        self.assertEqual(self.pushed("page"), 41)
        self.run_helper("page", "controls")
        self.assertEqual((self.pushed("go")["to"], self.pushed("go").get("turn")), ("controls", None), "that page does it itself")
        self.run_helper("shown", "40")      # Music notices late that it is gone. PhoneBox no longer told it that Tasks came
        self.assertEqual(self.pushed("page"), 41, "Tasks is still on screen")
        self.run_helper("shown", "10")      # a page that is not Dekko's
        self.assertEqual(self.pushed("page"), 10)
        self.assertFalse([path for _, path in self.box.asked if "goto" in path])
        self.run_helper("page", "music")
        self.assertIn(("POST", "/api/goto/dekko-music?countdown=0"), self.box.asked)
        self.box.asked.clear()
        self.run_helper("page", "next")
        self.assertFalse([path for _, path in self.box.asked if "goto" in path])
        self.run_helper("media", "next")
        self.assertIn(("POST", "/api/media/next"), self.box.asked)
        self.box.asked.clear()
        self.run_helper("media", "here")      # the island
        self.assertIn(("POST", "/api/media/playpause"), self.box.asked)
        self.assertLess(abs(self.pushed("here") - time.time() * 1000), 20_000)
        self.run_helper("seek", "61000")
        self.assertIn(("POST", "/api/media/seek?ms=61000"), self.box.asked)
        self.run_helper("lyrics", "1")
        self.assertIs(self.pushed("lyrics"), True)

    def test_refuses_what_it_does_not_know(self):
        for words in (["open", "nothing"], ["volume", "loud"], ["page", "../x"], ["media", "stop"], ["join", "1"], ["session", "x"], ["session", "1"], ["rm"], []):
            self.assertEqual(self.run_helper(*words).returncode, 1, words)

    def test_a_session_in_tmux_or_herdr(self):
        """Which window comes to the front is tried by hand (docs/TESTING.md): here nothing may open. The session belongs to no app, and nobody looks at it."""
        log = self.home / "log"
        for name in ("tmux", "herdr"):
            (self.home / name).write_text(f"""#!/bin/sh\necho "{name} $HERDR_SOCKET_PATH $*" >> '{log}'\ncase "$*" in *display-message*) echo '$2';; esac\n""")
            (self.home / name).chmod(0o755)
        self.env = {**self.env, "PATH": f"{self.home}:/usr/bin:/bin"}
        self.env.pop("HERDR_SOCKET_PATH", None)
        named = f"{self.home}/sessions/dekko-made-up/herdr.sock"
        for values, asked in (({}, []), ({"TMUX": "/tmp/made-up,7,0", "TMUX_PANE": "%3"}, ["tmux  -S /tmp/made-up display-message -p -t %3 #{session_id}", "tmux  -S /tmp/made-up select-window -t %3 ; select-pane -t %3",
                                                                                        "tmux  -S /tmp/made-up list-clients -F #{client_activity} #{client_pid} #{session_id} #{client_name}"]),
                              ({"HERDR_PANE_ID": "w1:p4", "HERDR_SOCKET_PATH": named}, [f"herdr {named} agent focus w1:p4"])):
            log.write_text("")
            # its parent ends at once, so that nothing leads to the terminal these tests run in
            process = int(subprocess.run(["/bin/sh", "-c", f"'{sys.executable}' -c 'import time; time.sleep(20)' >/dev/null 2>&1 & echo $!"], env=values, capture_output=True, text=True).stdout)
            time.sleep(.3)      # until then it is still the shell, and of macOS's own programs nobody is told the environment
            try:
                self.box.sessions = []
                self.assertIn("There is no AI session", self.run_helper("session", str(process)).stderr)
                self.box.sessions = [{"id": "without"}, {"id": "a", "pid": process}]
                done = self.run_helper("session", str(process))
                self.assertEqual((done.returncode, done.stderr), (1, "No window shows this session.\n"))
                self.assertEqual(log.read_text().splitlines(), asked)
            finally:
                os.kill(process, signal.SIGKILL)

    def test_the_branch_of_a_session(self):
        chosen = json.loads((self.home / "config.json").read_text())
        chosen["agents"]["enabled"] = True
        (self.home / "config.json").write_text(json.dumps(chosen))
        site = self.home / "site"
        for place, head in ((site / ".git", "main"), (site / ".git/worktrees/oak", "new-search")):
            place.mkdir(parents=True)
            (place / "HEAD").write_text(f"ref: refs/heads/{head}\n")
        (site / ".git/worktrees/oak/commondir").write_text("../..\n")
        (self.home / "oak").mkdir()
        (self.home / "oak/.git").write_text(f"gitdir: {site}/.git/worktrees/oak\n")
        sessions = [subprocess.Popen(["/bin/sleep", "30"], cwd=place) for place in (site, self.home / "oak")]
        self.box.sessions = [{"id": "far away"}, *({"id": str(one.pid), "pid": one.pid} for one in sessions)]
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        watcher = subprocess.Popen([str(self.helper), "watch"], env=self.env, stderr=subprocess.PIPE, text=True)
        try:
            self.assertTrue(until(lambda: self.pushed("checkouts")), self.box.pushed)
            self.assertEqual([(found["repo"], found["branch"]) for found in map(self.pushed("checkouts").get, (str(one.pid) for one in sessions))], [("site", "main"), ("site", "new-search")])
            (site / ".git/HEAD").write_text("ref: refs/heads/fix\n")
            self.assertTrue(until(lambda: self.pushed("checkouts")[str(sessions[0].pid)]["branch"] == "fix", 15), "it follows")
        finally:
            for one in (watcher, *sessions):
                one.terminate()
                one.communicate()

    def test_tells_the_phone_of_somebody_else_nothing(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        self.box.config_path = "/etc/hosts"      # not a file of the one who runs this
        watcher = subprocess.Popen([str(self.helper), "watch"], env=self.env, stderr=subprocess.PIPE, text=True)
        try:
            self.assertTrue(until(lambda: ("GET", "/api/info") in self.box.asked), self.box.asked)
            time.sleep(1)
            self.assertEqual(self.box.pushed, {})
        finally:
            watcher.terminate()
            watcher.communicate()

    def test_answers_without_an_end_do_not_pile_up(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        watcher = subprocess.Popen([str(self.helper), "watch"], env=self.env, stderr=subprocess.PIPE, text=True)
        try:
            self.assertTrue(until(lambda: self.pushed("music") is not None), self.box.asked)
            for self.box.trouble in ("drip", "flood"):
                before = len(self.box.asked)
                time.sleep(9)
                self.assertGreater(len(self.box.asked), before + 1)
                self.assertTrue(until(lambda: self.box.open <= 1, 1), f"{self.box.open} answers at once")
                memory = int(subprocess.run(["ps", "-o", "rss=", "-p", str(watcher.pid)], capture_output=True, text=True).stdout)
                self.assertLess(memory, 200_000, "KB of memory")
            self.assertIsNone(watcher.poll())
        finally:
            self.box.trouble = None
            watcher.terminate()
            watcher.communicate()

    def test_rests_while_no_phone_is_there(self):
        watcher = subprocess.Popen([str(self.helper), "watch"], env=self.env, stderr=subprocess.PIPE, text=True)
        try:
            self.assertTrue(until(lambda: ("GET", "/api/browsers") in self.box.asked), self.box.asked)
            time.sleep(5)
            self.assertEqual({path for _, path in self.box.asked}, {"/api/phones", "/api/browsers"})
            self.assertEqual(self.box.pushed, {})
            self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
            self.assertTrue(until(lambda: self.pushed("music") is not None, 14), "the phone came and was told nothing")
        finally:
            watcher.terminate()
            watcher.communicate()

    def test_a_player_by_its_real_name(self):
        """PhoneBox says "desktop" of an app with the bundle id made-up.nuvio.desktop. macOS knows what it is called."""
        app = self.home / "Nuvio.app/Contents"
        (app / "MacOS").mkdir(parents=True)
        (app / "Info.plist").write_text("""<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>made-up.nuvio.desktop</string>
            <key>CFBundleName</key><string>Nuvio</string><key>CFBundleExecutable</key><string>player</string><key>CFBundlePackageType</key><string>APPL</string><key>LSUIElement</key><true/></dict></plist>""")
        (self.home / "player.swift").write_text("import AppKit\nNSApplication.shared.run()\n")
        subprocess.run(["swiftc", "-Onone", "-o", str(app / "MacOS/player"), str(self.home / "player.swift")], check=True, capture_output=True)
        player = subprocess.Popen([str(app / "MacOS/player")])
        self.addCleanup(player.wait)
        self.addCleanup(player.kill)
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 + 60000}]
        self.box.state = {"media": {"app": "desktop", "title": "A long film", "artist": "", "playing": True, "durMs": 1000}}
        time.sleep(1)      # until macOS knows of it
        chosen = json.loads((self.home / "config.json").read_text())
        for always, opens in (([], False), (["nuvio"], True)):
            chosen["music"]["always"] = always
            (self.home / "config.json").write_text(json.dumps(chosen))
            self.box.pushed.pop("dekko-music", None)
            watcher = subprocess.Popen([str(self.helper), "watch"], env=self.env, stderr=subprocess.DEVNULL)
            try:
                self.assertTrue(until(lambda: self.pushed("music") is not None, 14))
                self.assertIs(self.pushed("music"), opens, always)
            finally:
                watcher.kill()
                watcher.wait()

    def test_a_muted_microphone_that_is_not_there_is_remembered(self):
        kept = self.state / "muted-microphones.json"
        kept.write_text('{"a headset that was unplugged": 0.5}')
        self.assertEqual(self.run_helper("unmute").returncode, 0)
        self.assertEqual(json.loads(kept.read_text()), {"a headset that was unplugged": .5})
        kept.write_text("{}")
        self.run_helper("unmute")
        self.assertFalse(kept.exists())

    def test_watcher(self):
        self.box.phones = [{"id": "p", "lastSeen": time.time() * 1000 - 60000}]      # that one is gone
        self.box.browsers = [{"id": "b", "name": "Old iPhone", "lastSeen": time.time() * 1000 + 60000}]
        self.box.art = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DAAMQACf4B/8hXyFkAAAAASUVORK5CYII=")
        self.box.state = {"media": {"app": "Music", "title": "Slow Tide", "artist": "The Quiet Meridian", "playing": True, "artId": 1, "durMs": 1000}}
        watcher = subprocess.Popen([str(self.helper), "watch"], env=self.env, stderr=subprocess.PIPE, text=True)
        try:
            end = time.time() + 10
            while time.time() < end and self.pushed("cover") is None:
                time.sleep(.1)
            self.assertIn("dock", self.pushed("running"))
            self.assertNotIn("gone", self.pushed("running"))
            self.assertIs(self.pushed("locked"), False)
            self.assertIs(self.pushed("music"), True)
            self.assertTrue(self.pushed("cover").startswith("data:image/jpeg;base64,"), self.pushed("cover"))
            self.assertIsInstance(self.pushed("outputs"), list)
            for output in self.pushed("outputs"):
                self.assertEqual(sorted(output), ["kind", "n", "name", "on"])
            self.assertEqual(sorted(self.pushed("live")), ["camera", "canMute", "microphone", "muted"])
            self.assertIs(self.pushed("away"), False)      # a song plays
            self.assertIs(self.pushed("dark"), False)
            asked = len(self.box.asked)
            self.box.state["media"]["playing"] = False
            time.sleep(3)
            self.assertIs(self.pushed("music"), False)
            self.assertLess(len(self.box.asked) - asked, 8, "it asks too often")
        finally:
            watcher.terminate()
            watcher.communicate()


if __name__ == "__main__":
    unittest.main()
