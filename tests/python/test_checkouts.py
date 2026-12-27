"""Which repository and branch a session works on, read from what Git itself writes, and when that is sent to the phone."""
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from helpers import ROOT

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper import checkouts  # noqa: E402


@unittest.skipUnless(shutil.which("git"), "needs git")
class Checkouts(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if sys.version_info >= (3, 10) else tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name).resolve()
        self.site = self.home / "code/site"
        self.site.mkdir(parents=True)
        self.git("init", "-q")
        self.git("symbolic-ref", "HEAD", "refs/heads/main")
        self.git("commit", "-q", "--allow-empty", "-m", "first")

    def git(self, *words, at=None):
        own = ["-c", "user.name=Somebody", "-c", "user.email=somebody@example.com", "-c", "commit.gpgsign=false", "-c", "protocol.file.allow=always", "-c", "core.hooksPath=/dev/null"]
        return subprocess.run(["git", *own, *words], cwd=at or self.site, check=True, capture_output=True, text=True).stdout.strip()

    def about(self, place):
        found = checkouts.about(self.home / place, self.home)
        self.assertEqual(found.pop("folder"), "~/" + place)
        return found

    def test_a_branch_and_a_folder_below(self):
        self.assertEqual(self.about("code/site"), {"repo": "site", "branch": "main"})
        self.git("checkout", "-q", "-b", "feature/new-search")
        (self.site / "src/deep").mkdir(parents=True)
        self.assertEqual(self.about("code/site/src/deep"), {"repo": "site", "branch": "feature/new-search"})

    def test_a_worktree_belongs_to_its_repository(self):
        self.git("worktree", "add", "-q", "-b", "oak", str(self.home / "bold-oak-a3f2"))
        self.assertEqual(self.about("bold-oak-a3f2"), {"repo": "site", "branch": "oak"})
        self.git("clone", "-q", "--bare", str(self.site), str(self.home / "shop.git"))
        self.git("worktree", "add", "-q", "-b", "till", str(self.home / "till"), at=self.home / "shop.git")
        self.assertEqual(self.about("till"), {"repo": "shop", "branch": "till"})

    def test_a_submodule_has_a_name_of_its_own(self):
        self.git("clone", "-q", str(self.site), str(self.home / "outer"))
        self.git("submodule", "add", "-q", str(self.site), "part", at=self.home / "outer")
        self.assertEqual(self.about("outer/part")["repo"], "part")

    def test_a_commit_without_a_branch(self):
        self.git("checkout", "-q", "--detach")
        self.assertEqual(self.about("code/site"), {"repo": "site", "branch": self.git("rev-parse", "HEAD")[:7]})

    def test_nothing_to_tell(self):
        for place, files in {"plain": {}, "broken": {".git": "gitdir: nowhere\n"}, "odd": {".git": "what"}, "empty": {".git/HEAD": ""}}.items():
            (self.home / place).mkdir()
            for name, text in files.items():
                (self.home / place / name).parent.mkdir(exist_ok=True)
                (self.home / place / name).write_text(text)
            self.assertEqual(self.about(place), {}, place)
        (self.home / "tables/.git").mkdir(parents=True)
        (self.home / "tables/.git/HEAD").write_text("ref: refs/heads/.invalid\n")
        self.assertEqual(self.about("tables"), {"repo": "tables"}, "a repository that keeps its branches in tables")
        self.assertEqual(self.about("gone"), {})
        self.git("init", "-q", at=self.home)
        self.assertEqual(self.about("plain"), {}, "a repository of all your settings is not the project")
        self.assertEqual(checkouts.about(self.home, self.home), {"folder": str(self.home)})

    def test_the_sessions_of_phonebox(self):
        folder = {1: str(self.site), 2: None}.get
        agent = SimpleNamespace(json=lambda path: {"sessions": [{"pid": 1}, {"pid": 2}, {"id": "far away"}]})
        with mock.patch.object(checkouts, "part", lambda name: SimpleNamespace(folder=folder)):
            self.assertEqual(checkouts.every(agent), {"1": {"folder": str(self.site), "repo": "site", "branch": "main"}})
            self.assertIsNone(checkouts.every(SimpleNamespace(json=lambda path: None)))


class Watcher(unittest.TestCase):
    """The part that keeps running. Its own test for Linux and Windows is in test_linux.py; here only when it looks at all."""

    def reads(self, **agents):
        from dekko_helper import watcher
        looked = threading.Event()
        one = SimpleNamespace(config={"agents": {"enabled": True, "show": "both", "branch": "auto", **agents}}, reads_checkouts=False, checkouts=None, agent=None)
        with mock.patch.object(watcher.checkouts, "every", lambda agent: looked.set() or {"1": {}}):
            watcher.Watcher.read_checkouts(one)
            looked.wait(1 if one.reads_checkouts or one.checkouts else 0)
        return looked.is_set()

    @unittest.skipIf(sys.platform == "darwin", "a Mac has a helper of its own")
    def test_only_when_it_is_shown(self):
        self.assertTrue(self.reads())
        for off in ({"enabled": False}, {"show": "limits"}, {"branch": "never"}):
            self.assertFalse(self.reads(**off), off)


if __name__ == "__main__":
    unittest.main()
