"""install.sh and `dekko update`, with a repository of their own in place of the one on GitHub."""
import copy
import os
import platform
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from helpers import CONFIG, ROOT, THEIRS, Home
from phonebox import FakePhoneBox

from dekko.installer import news_since


class Update(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)
        self.home = Home(self.box, CONFIG, computer=platform.system())
        self.addCleanup(self.home.close)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.origin, self.bin = Path(folder.name) / "origin", Path(folder.name) / "bin"
        shutil.copytree(ROOT, self.origin, ignore=shutil.ignore_patterns(".git", "node_modules", "build", "media", "__pycache__"))
        self.commit("--initial-branch=main")
        self.bin.mkdir()
        self.program("curl", "exit 7")      # no PhoneBox answers
        self.program("pactl", "exit 0")
        self.place, self.link = self.home.path / ".dekko", self.home.path / ".local/bin/dekko"

    def program(self, name, line):
        (self.bin / name).write_text(f"#!/bin/sh\n{line}\n")
        (self.bin / name).chmod(0o755)

    def commit(self, first=None):
        for words in ([["init", "--quiet", first]] if first else []) + [["add", "-A"], ["-c", "gc.auto=0", "-c", "maintenance.auto=false", "-c", "user.name=A", "-c", "user.email=a@example.com", "commit", "--quiet", "-m", "x"]]:
            subprocess.run(["git", "-C", str(self.origin), *words], check=True)

    def run_it(self, *words, **more):
        env = self.home.env(DEKKO_FROM=f"file://{self.origin}", **more)
        done = subprocess.run([str(word) for word in words], env={**env, "PATH": f"{self.bin}:{env['PATH']}"}, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=60)
        self.said = done.stdout + done.stderr
        return done.returncode

    def test_from_nothing_to_an_update(self):
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 0, self.said)
        self.assertIn("It needs PhoneBox", self.said)
        self.assertIn("\n  1. Install PhoneBox", self.said)
        self.assertEqual(os.path.realpath(self.link), os.path.realpath(self.place / "dekko"))
        only_what_runs = lambda: self.assertEqual([part for part in ("docs/media", "site", "tests") if (self.place / part).exists()], [])  # noqa: E731
        only_what_runs()
        self.program("curl", "exit 0")
        self.assertEqual(self.run_it("bash", ROOT / "install.sh", DEKKO_NO_OPEN="1"), 0, self.said)      # again: nothing breaks
        self.assertIn("Updating", self.said)
        self.assertEqual(self.run_it(self.link, "install"), 0, self.said)
        self.assertEqual(self.run_it(self.link, "update"), 0, self.said)
        self.assertIn("This is the newest version.", self.said)

        changelog = self.origin / "CHANGELOG.md"
        changelog.write_text(changelog.read_text().replace("## ", "## 99.0.0 (2099-01-01)\n\n- Something new\n\n## ", 1))
        version = self.origin / "src/dekko/__init__.py"
        version.write_text('__version__ = "99.0.0"\n')
        self.commit()
        self.assertEqual(self.run_it(self.link, "update"), 0, self.said)
        self.assertIn("- Something new", self.said)
        only_what_runs()
        self.assertEqual(self.said.count("## "), 1, "only what is new")
        self.run_it(self.link, "status")
        self.assertIn("Dekko 99.0.0, installed: 99.0.0", self.said)

        (self.place / "README.md").write_text("mine")
        self.assertEqual(self.run_it(self.link, "update"), 1)
        self.assertIn("You changed Dekko's own files", self.said)
        self.assertEqual((self.place / "README.md").read_text(), "mine")

    def test_with_homebrew(self):
        """As it is there: a folder for each version, opt/dekko for the newest, and a `brew` that is made up."""
        prefix = self.home.path / "homebrew"
        old, new, link = prefix / "Cellar/dekko/1.0.0/libexec", prefix / "Cellar/dekko/99.0.0/libexec", prefix / "bin/dekko"
        shutil.copytree(self.origin, old, ignore=shutil.ignore_patterns(".git"))
        (old / "CHANGELOG.md").rename(old.parent / "CHANGELOG.md")      # Homebrew does that
        for place, goal in ((link, old / "dekko"), (prefix / "opt/dekko", old.parent)):
            place.parent.mkdir(exist_ok=True)
            place.symlink_to(goal)
        brew = prefix / "bin/brew"
        brew.write_text(f'#!/bin/sh\necho "$@" >> "{prefix}/asked"\n[ "$1" = upgrade ] && [ -d "{new}" ] && ln -sfn "{new.parent}" "{prefix}/opt/dekko"\n[ ! -e "{prefix}/broken" ] || {{ echo "no network" >&2; exit 1; }}\n')
        brew.chmod(0o755)
        self.assertEqual(self.run_it(link, "install"), 0, self.said)
        self.assertEqual(self.run_it(link, "update"), 0, self.said)
        self.assertIn("This is the newest version.", self.said)
        self.assertEqual((prefix / "asked").read_text(), "update --quiet\nupgrade --quiet dekko\n")

        shutil.copytree(old.parent, new.parent)
        (new.parent / "CHANGELOG.md").write_text((old.parent / "CHANGELOG.md").read_text().replace("## ", "## 99.0.0 (2099-01-01)\n\n- Something new\n\n## ", 1))
        (new / "src/dekko/__init__.py").write_text('__version__ = "99.0.0"\n')
        self.assertEqual(self.run_it(link, "update"), 0, self.said)
        self.assertIn("- Something new", self.said)
        self.assertIn('"version": "99.0.0"', (self.home.share / "state/install.json").read_text())

        self.assertEqual(self.run_it(link, "demo", "--build-only"), 0, self.said)
        self.assertFalse((old / "build").exists(), "Homebrew's folder is not for files of ours")
        (prefix / "broken").write_text("")
        self.assertEqual(self.run_it(link, "update"), 1)
        self.assertIn("no network", self.said)
        self.assertEqual(self.run_it(link, "uninstall"), 0, self.said)
        self.assertIn("brew uninstall dekko", self.said)

    def test_a_folder_of_your_own(self):
        done = subprocess.run(["bash", str(ROOT / "install.sh")], cwd=self.home.path, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=60,
                              env={**self.home.env(DEKKO_FROM=f"file://{self.origin}", DEKKO_DIR="mine"), "PATH": f"{self.bin}:/usr/bin:/bin:/usr/sbin"})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(os.path.realpath(self.link), os.path.realpath(self.home.path / "mine/dekko"))

    def test_leaves_what_is_not_its_own(self):
        self.place.mkdir()
        (self.place / "file").write_text("mine")
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 1)
        self.assertIn("is not Dekko", self.said)
        self.assertEqual([item.name for item in self.place.iterdir()], ["file"])

    def test_news(self):
        text = "# Changelog\n\n## 1.2.0 (x)\n\n- B\n\n## 1.1.0 (x)\n\n- A\n"
        self.assertEqual(news_since(text, "1.1.0"), "## 1.2.0 (x)\n\n- B")
        self.assertEqual(news_since(text, "1.2.0"), "")
        self.assertEqual(news_since(text, "0.9"), "")


if __name__ == "__main__":
    unittest.main()
