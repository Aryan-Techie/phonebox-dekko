"""Paths, and one run of ./dekko in a home folder of its own."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if os.name != "nt" and not all(os.access(fake, os.X_OK) for fake in (ROOT / "tests/fakes/bin").iterdir()):
    sys.exit("The stand-ins in tests/fakes/bin are not executable, so the tests would start the real launchctl. Copy the folder with its permissions.")
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "tests" / "fakes")]

THEIRS = {      # PhoneBox settings of someone who has pages, shortcuts and rules of their own
    "port": 8765,
    "display": {"theme": "warm", "pageBar": "visible", "accent": "#0A84FF", "homePage": "home"},
    "pages": [
        {"id": "home", "title": "Home", "enabled": True, "widgets": [{"id": "clock-1", "type": "clock", "options": {"note": "uni©ode"}}]},
        {"id": "system", "title": "System", "enabled": False, "widgets": []},
        {"id": "deck", "title": "Shortcuts", "enabled": True, "widgets": [
            {"id": "all", "type": "shortcuts", "options": {"columns": 4}}, {"id": "bare", "type": "shortcuts"},
            {"id": "stack", "type": "stack", "options": {"items": [{"id": "inner", "type": "shortcuts", "options": {"ids": []}}]}},
            {"id": "some", "type": "shortcuts", "options": {"ids": ["terminal"], "note": "chosen"}}]},
    ],
    "shortcuts": [{"id": "terminal", "label": "Terminal", "cmd": "open", "args": "-a Terminal"}],
    "rules": [{"id": "night", "name": "Night", "when": "time", "then": "goto", "page": "home"}],
    "phones": [{"id": "abc", "name": "Desk phone", "homePage": "home"}],
    "somethingNew": {"kept": [1, 2.5, None, True]},
}
CONFIG = {
    "browsers": ["Example Browser"],
    "shortcuts": {"grid": [{"name": "Mail", "app": "Mail"}, {"name": "Reader", "url": "https://private.example.com/u/7"}], "dock": []},
}


COMMANDS = [{"name": "Good", "run": "echo done && umask"}, {"name": "Bad", "run": "echo no such thing >&2; exit 3"}, {"name": "Long", "run": "/bin/sleep 41 & /bin/sleep 42; echo never"}]


def until(true, seconds=6):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if true():
            return True
        time.sleep(.05)
    return False


def sleeping():
    """What the command "Long" started."""
    return [line for line in subprocess.run(["ps", "-Ao", "args"], capture_output=True, text=True).stdout.splitlines() if line in ("/bin/sleep 41", "/bin/sleep 42")]


class RunsCommands:
    """What both helpers do with COMMANDS. A test case gives `act(*words)`, `pushed(key)` and `state`, its folder."""

    def ran(self, id):
        return until(lambda: (self.pushed("ran") or {}).get("id") == id) and self.pushed("ran")["ok"]

    def test_commands_run_and_say_how_they_ended(self):
        self.assertEqual(self.act("open", "good"), 0)
        self.assertIs(self.ran("good"), True)
        *_, done, umask = (self.state / "run-good.log").read_text().split()      # the login shell may have complained before
        self.assertEqual(done, "done")
        self.assertNotEqual(int(umask, 8), 0o077, "files a command makes are as private as from the terminal, not more")
        self.act("open", "bad")
        self.assertIs(self.ran("bad"), False)
        self.assertIn("no such thing", (self.state / "run-bad.log").read_text())
        self.assertEqual((self.state / "run-bad.log").stat().st_mode & 0o077, 0)
        for words in (["run", "nothing"], ["run"], ["open", "../good"]):
            self.assertEqual(self.act(*words), 1, words)

    def test_a_hold_ends_a_command_and_all_it_started(self):
        self.act("open", "long")
        self.assertTrue(until(lambda: len(sleeping()) == 2))
        self.act("open", "long")      # a second tap starts no second one
        time.sleep(.3)
        self.assertEqual(len(sleeping()), 2)
        self.assertEqual(self.act("close", "long"), 0)
        self.assertTrue(until(lambda: not sleeping()))
        self.assertIsNone(self.pushed("ran"), "a stopped command neither worked nor failed")
        self.act("close", "long")


class Home:
    """A throwaway home folder in which ./dekko can do what it wants. The installer takes itself to be on `computer`, so
    both kinds are tested wherever the tests run."""

    def __init__(self, box, chosen=None, token=False, computer="Darwin"):
        self.computer, self.address = computer, box.address if box else "http://127.0.0.1:9"
        self.folder = tempfile.TemporaryDirectory()
        self.path = Path(self.folder.name).resolve()
        self.log, self.running, self.broken = self.path / "log", self.path / "running", self.path / "broken"
        self.log.write_text("")
        self.config = self.path / ".config/dekko/config.json"
        self.share = self.path / ".local/share/dekko"
        self.agents = self.path / ("Library/LaunchAgents" if computer == "Darwin" else ".config/systemd/user")
        if chosen is not None:
            self.write_config(chosen)
        if token:
            (self.config.parent / "todoist-token").write_text("secret-token\n")

    def write_config(self, value):
        self.config.parent.mkdir(parents=True, exist_ok=True)
        self.config.write_text(json.dumps({"phonebox": self.address, **value}))

    def env(self, **more):
        return {**more, "HOME": str(self.path), "PATH": f"{ROOT}/tests/fakes/bin:/usr/bin:/bin:/usr/sbin", "PYTHONDONTWRITEBYTECODE": "1",
               "DEKKO_TEST_LOG": str(self.log), "DEKKO_TEST_RUNNING": str(self.running), "DEKKO_TEST_BROKEN": str(self.broken), "DEKKO_COMPUTER": self.computer, "LANG": os.environ.get("LANG", "en_US.UTF-8")}

    def dekko(self, *words, input="", **more):
        if self.config.exists():      # without an address Dekko takes the usual one, and that may be somebody's real PhoneBox
            address = json.loads(self.config.read_text()).get("phonebox", "")
            if not address or address.endswith(":8765"):
                raise AssertionError("a test must not talk to the PhoneBox of this computer")
        done = subprocess.run([sys.executable, str(ROOT / "dekko"), *words], env=self.env(**more), input=input, capture_output=True, text=True, timeout=60)
        self.said = done.stdout + done.stderr
        return done.returncode

    def close(self):
        until(lambda: shutil.rmtree(self.path, ignore_errors=True) or not self.path.exists())      # a compiler may still be writing
        self.folder.cleanup()
