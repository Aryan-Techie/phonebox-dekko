"""Paths, and one run of ./dekko in a home folder of its own."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "tests" / "fakes")]

THEIRS = {      # PhoneBox settings of someone who has pages, shortcuts and rules of their own
    "port": 8765,
    "display": {"theme": "warm", "pageBar": "visible", "accent": "#0A84FF", "homePage": "home"},
    "pages": [
        {"id": "home", "title": "Home", "enabled": True, "widgets": [{"id": "clock-1", "type": "clock", "options": {"note": "uni©ode"}}]},
        {"id": "system", "title": "System", "enabled": False, "widgets": []},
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


class Home:
    """A throwaway home folder in which ./dekko can do what it wants. The installer takes itself to be on `computer`, so
    both kinds are tested wherever the tests run."""

    def __init__(self, box, chosen=None, token=False, computer="Darwin"):
        self.computer = computer
        self.folder = tempfile.TemporaryDirectory()
        self.path = Path(self.folder.name).resolve()
        self.log, self.running, self.broken = self.path / "log", self.path / "running", self.path / "broken"
        self.log.write_text("")
        self.config = self.path / ".config/dekko/config.json"
        self.share = self.path / ".local/share/dekko"
        self.agents = self.path / ("Library/LaunchAgents" if computer == "Darwin" else ".config/systemd/user")
        if chosen is not None:
            self.write_config({"phonebox": box.address, **chosen})
        if token:
            (self.config.parent / "todoist-token").write_text("secret-token\n")

    def write_config(self, value):
        self.config.parent.mkdir(parents=True, exist_ok=True)
        self.config.write_text(json.dumps(value))

    def env(self, **more):
        return {**more, "HOME": str(self.path), "PATH": f"{ROOT}/tests/fakes/bin:/usr/bin:/bin:/usr/sbin", "PYTHONDONTWRITEBYTECODE": "1",
               "DEKKO_TEST_LOG": str(self.log), "DEKKO_TEST_RUNNING": str(self.running), "DEKKO_TEST_BROKEN": str(self.broken), "DEKKO_COMPUTER": self.computer, "LANG": os.environ.get("LANG", "en_US.UTF-8")}

    def dekko(self, *words, **more):
        done = subprocess.run([sys.executable, str(ROOT / "dekko"), *words], env=self.env(**more), capture_output=True, text=True, timeout=60)
        self.said = done.stdout + done.stderr
        return done.returncode

    def close(self):
        self.folder.cleanup()
