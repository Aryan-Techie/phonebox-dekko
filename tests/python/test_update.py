"""install.sh, `dekko update` and `dekko rollback`, with a repository and releases of their own in place of those on GitHub."""
import copy
import io
import json
import os
import platform
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

from helpers import CONFIG, ROOT, THEIRS, Home
from phonebox import FakePhoneBox
from releases import Maker

from dekko import __version__ as NOW

NEW = "99.0.0"


class Update(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)
        self.home = Home(self.box, CONFIG, computer=platform.system())
        self.addCleanup(self.home.close)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.origin, self.bin, self.releases = (Path(folder.name) / name for name in ("origin", "bin", "releases"))
        self.maker = Maker()
        shutil.copytree(ROOT, self.origin, ignore=shutil.ignore_patterns(".git", "node_modules", "build", "media", "__pycache__"))
        (self.origin / "src/dekko/release.pub").write_text(self.maker.line + "\n")
        self.git("init", "--quiet", "--initial-branch=main")
        self.bin.mkdir()
        self.program("curl", 'case "$*" in *file://*) exec /usr/bin/curl "$@" ;; esac; exit 7')      # no PhoneBox answers
        self.program("pactl", "exit 0")
        self.place, self.link = self.home.path / ".dekko", self.home.path / ".local/bin/dekko"
        self.release(NOW)

    def program(self, name, line):
        (self.bin / name).write_text(f"#!/bin/sh\n{line}\n")
        (self.bin / name).chmod(0o755)

    def git(self, *words, place=None):
        return subprocess.run(["git", "-C", str(place or self.origin), "-c", "gc.auto=0", "-c", "maintenance.auto=false", "-c", "user.name=A", "-c", "user.email=a@example.com", *words],
                              check=True, capture_output=True, text=True).stdout.strip()

    def release(self, version, **other):
        """Commits what is there, tags it, and publishes it."""
        self.git("add", "-A")
        self.git("commit", "--quiet", "--allow-empty", "-m", version)
        self.git("tag", "--force", "v" + version)
        return self.maker.publish(self.releases, version, **{"commit": self.git("rev-parse", "HEAD"), **other})

    def write_new(self, place=None, **other):
        """The next version, as a folder or as a commit."""
        place = place or self.origin
        changelog = next(folder / "CHANGELOG.md" for folder in (place, place.parent) if (folder / "CHANGELOG.md").exists())
        changelog.write_text(changelog.read_text().replace("## ", f"## {NEW} (2099-01-01)\n\n- Something new\n\n## ", 1))
        (place / "src/dekko/__init__.py").write_text(f'__version__ = "{NEW}"\n')

    def run_it(self, *words, input=None, compiled=False, **more):
        env = self.home.env(**{"DEKKO_FROM": f"file://{self.origin}", "DEKKO_RELEASES": f"file://{self.releases}", "DEKKO_NO_OPEN": "1", **more})      # else the settings page would open, and wait to be closed
        if compiled:
            del env["PYTHONDONTWRITEBYTECODE"]
        done = subprocess.run([str(word) for word in words], env={**env, "PATH": f"{self.bin}:{env['PATH']}"}, input=input or "", capture_output=True, text=True, timeout=60)
        self.said = done.stdout + done.stderr
        return done.returncode

    def installed(self):
        return json.loads((self.home.share / "state/install.json").read_text())["version"]

    def get(self):
        """Dekko from install.sh, installed."""
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 0, self.said)
        self.assertEqual(self.run_it(self.link, "install"), 0, self.said)
        self.assertEqual(self.installed(), NOW)
        return self.git("rev-parse", "HEAD", place=self.place)

    def assertUntouched(self, head):
        self.assertEqual(self.git("rev-parse", "HEAD", place=self.place), head)
        self.assertEqual(self.git("status", "--porcelain", place=self.place), "")
        self.assertEqual(self.installed(), NOW)

    def test_from_nothing_to_an_update_and_back(self):
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 0, self.said)
        self.assertIn("It needs PhoneBox", self.said)
        self.assertIn("settings page leads you there", self.said)
        self.assertIn("Opening Dekko's settings", self.said)
        self.assertEqual(os.path.realpath(self.link), os.path.realpath(self.place / "dekko"))
        only_what_runs = lambda: self.assertEqual([part for part in ("docs/media", "site", "tests") if (self.place / part).exists()], [])  # noqa: E731
        only_what_runs()
        self.program("curl", 'case "$*" in *file://*) exec /usr/bin/curl "$@" ;; esac')
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 0, self.said)      # again: nothing breaks
        self.assertIn("Updating", self.said)
        head = self.get()
        for words in (["update"], ["update", "--check"]):
            self.assertEqual(self.run_it(self.link, *words), 0, self.said)
            self.assertIn(f"Dekko {NOW} is the newest version.", self.said)
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 1)
        self.assertIn("There is no version to go back to", self.said)

        self.write_new()
        self.release(NEW)
        self.git("commit", "--quiet", "--allow-empty", "-m", "main goes on, and that is no release")
        self.assertEqual(self.run_it(self.link, "update", "--check"), 0, self.said)
        self.assertIn(f"Dekko {NEW} came out on 2099-01-01. You have {NOW}.", self.said)
        self.assertIn("- Something new", self.said)
        self.assertUntouched(head)
        for answer, code, words in ((None, 1, "needs your yes"), ("\n", 0, "Nothing was changed."), ("n\n", 0, "Nothing was changed.")):
            self.assertEqual(self.run_it(self.link, "update", input=answer), code, self.said)
            self.assertIn(words, self.said)
            self.assertUntouched(head)
        self.run_it(self.link, "status")
        self.assertIn(f"{NEW} is out", self.said)

        self.assertEqual(self.run_it(self.link, "update", input="y\n"), 0, self.said)
        self.assertEqual(self.said.count("- Something new"), 1)
        self.assertIn(f"To go back to {NOW}: ", self.said)
        only_what_runs()
        self.assertEqual((self.installed(), self.git("rev-parse", "HEAD", place=self.place)), (NEW, self.git("rev-parse", "v" + NEW)))
        self.run_it(self.link, "status")
        self.assertIn(f"Dekko {NEW}, installed: {NEW}\nConfig", self.said)

        self.assertEqual(self.run_it(self.link, "rollback", input="y\n"), 0, self.said)
        self.assertIn(f"Dekko {NOW} is back.", self.said)
        self.assertUntouched(head)
        self.run_it(self.link, "status")
        self.assertNotIn("is out", self.said, "who went back is left in peace")
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 1)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        self.assertEqual(self.installed(), NEW)

    def test_install_sh_brings_the_release_and_nothing_else(self):
        tagged = self.git("rev-parse", "HEAD")
        (self.origin / "src/dekko/__init__.py").write_text("raise SystemExit('not a release')\n")
        self.git("commit", "--quiet", "-am", "main goes on")
        self.assertEqual(self.get(), tagged)
        self.git("pull", "--quiet", place=self.place)      # who wants to can still follow main by hand
        self.assertEqual(self.git("rev-parse", "HEAD", place=self.place), self.git("rev-parse", "HEAD"))
        shutil.rmtree(self.place)
        self.maker.publish(self.releases, NOW, commit="1" * 40)
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 1)
        self.assertIn("is not what the release says", self.said)
        self.assertFalse(self.place.exists())
        shutil.rmtree(self.releases)
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 1)
        self.assertIn("does not say which release is the newest", self.said)

    def test_install_sh_says_how_to_get_what_is_missing(self):
        """A fresh Ubuntu has neither git nor curl, and whoever comes for an old phone may never have used either."""
        def said(manager, *there, system="Linux"):
            with tempfile.TemporaryDirectory() as folder:
                programs, home = Path(folder, "bin"), Path(folder, "home")
                programs.mkdir()
                home.mkdir()
                for name in ("bash", "id", "cut"):
                    (programs / name).symlink_to(shutil.which(name))
                for name in filter(None, (manager, *there)):
                    (programs / name).symlink_to(shutil.which("true"))
                (programs / "uname").write_text(f"#!{shutil.which('sh')}\necho {system}\n")
                (programs / "uname").chmod(0o755)
                done = subprocess.run([shutil.which("bash"), str(ROOT / "install.sh")], env={"PATH": str(programs), "HOME": str(home)}, capture_output=True, text=True)
                self.assertEqual((done.returncode, done.stdout, list(home.iterdir())), (1, "", []))
                return done.stderr
        self.assertEqual(said("apt-get", "python3", "systemctl", "pactl"), "Dekko needs these programs, which are not here: curl git\nThis gets them: sudo apt install curl git\nThen run it again.\n")
        for manager, command in (("apt-get", "apt install git python3 pulseaudio-utils"), ("dnf", "dnf install git python3 pulseaudio-utils"), ("zypper", "zypper install git python3 pulseaudio-utils"), ("pacman", "pacman -S git python libpulse")):
            self.assertIn(f": sudo {command}\n", said(manager, "curl", "systemctl"))
        self.assertEqual(said(None, "curl", "systemctl", "python3", "pactl"), "Dekko needs these programs, which are not here: git\n", "a system it does not know")
        without = said("apt-get", "curl", "git", "python3", "pactl")
        self.assertIn("systemd", without)
        self.assertNotIn("sudo", without, "systemd is nothing one adds")

    def test_takes_nothing_that_is_not_proven(self):
        head = self.get()
        self.write_new()
        release = self.release(NEW)
        latest = self.releases / "latest/download"
        signed = latest.joinpath("release.json").read_bytes()

        latest.joinpath("release.json").write_bytes(signed.replace(b"Something new", b"Something bad"))
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("not signed with Dekko's key", self.said)
        self.assertNotIn("Something bad", self.said)
        Maker("somebody else").publish(self.releases, NEW, commit=release["commit"])
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("not signed with Dekko's key", self.said)
        self.assertUntouched(head)

        self.release(NEW, commit=head)      # the tag was moved after the signature
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("is not the commit that was signed", self.said)
        self.assertUntouched(head)

        self.maker.publish(self.releases, "0.1.0")      # an older one is no news, however well it is signed
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        self.assertIn("is the newest version", self.said)
        latest.joinpath("release.json.sig").unlink()
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("Nothing was changed", self.said)
        self.assertUntouched(head)

    def test_only_the_version_that_was_shown(self):
        head = self.get()
        self.write_new()
        self.release(NEW)
        self.assertEqual(self.run_it(self.link, "update", "98.0.0", "--yes"), 1)
        self.assertIn(f"The newest version is {NEW}, not 98.0.0", self.said)
        self.assertUntouched(head)
        self.assertEqual(self.run_it(self.link, "update", NEW, "--yes"), 0, self.said)

    def test_what_does_not_install_goes_again(self):
        head = self.get()
        self.write_new()
        (self.origin / "src/dekko/pages.py").write_text("raise SystemExit('this one is broken')\n")
        self.release(NEW)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("this one is broken", self.said)
        self.assertIn(f"Nothing is different from before: Dekko {NOW} runs.", self.said)
        self.assertUntouched(head)

    def test_what_does_not_install_leaves_nothing_compiled(self):
        """Python takes a compiled file for good if the source has its size and its second, and "1.10.0" is as long as "1.11.0"."""
        self.write_new()
        there = self.origin / "src/dekko/__init__.py"
        there.write_text(f'__version__ = "{NOW}"\n')      # the same length as the next one
        same = NOW[:-1] + "9"
        self.release(NOW)
        self.get()
        there.write_text(f'__version__ = "{same}"\n')
        (self.origin / "src/dekko/pages.py").write_text("raise SystemExit('this one is broken')\n")
        self.release(same)
        for _ in range(3):
            self.assertEqual(self.run_it(self.link, "update", "--yes", compiled=True), 1)
            self.assertEqual(self.run_it(self.link, "--version", compiled=True), 0)
            self.assertIn(NOW, self.said)
            self.assertEqual(self.installed(), NOW)

    def test_back_and_forth_within_a_second(self):
        """The same trap when somebody goes back at once, or a script does."""
        self.write_new()
        there, same = self.origin / "src/dekko/__init__.py", NOW[:-1] + "9"
        there.write_text(f'__version__ = "{NOW}"\n')
        self.release(NOW)
        self.get()
        there.write_text(f'__version__ = "{same}"\n')
        self.release(same)
        for _ in range(3):
            for word, version in (("update", same), ("rollback", NOW)):
                self.assertEqual(self.run_it(self.link, word, "--yes", compiled=True), 0, self.said)
                self.run_it(self.link, "--version", compiled=True)
                self.assertIn(version, self.said)

    def test_a_failed_update_leaves_the_way_back_of_the_one_before(self):
        self.get()
        self.write_new()
        self.release(NEW)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        (self.origin / "src/dekko/__init__.py").write_text('__version__ = "99.0.1"\n')
        (self.origin / "src/dekko/pages.py").write_text("raise SystemExit('this one is broken')\n")
        self.release("99.0.1")
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn(f"Dekko {NEW} runs.", self.said)
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 0, self.said)
        self.assertEqual(self.installed(), NOW)

    def test_going_back_leaves_commits_alone(self):
        self.get()
        self.write_new()
        self.release(NEW)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        (self.place / "mine.txt").write_text("mine")
        self.git("add", "mine.txt", place=self.place)
        self.git("commit", "--quiet", "-m", "mine", place=self.place)
        mine = self.git("rev-parse", "HEAD", place=self.place)
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 1)
        self.assertIn("has commits of its own", self.said)
        self.assertEqual((self.git("rev-parse", "HEAD", place=self.place), self.installed()), (mine, NEW))
        self.git("reset", "--quiet", "--hard", "HEAD~1", place=self.place)
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 0, self.said)

    def test_the_internet_goes_away_in_the_middle(self):
        for name in ("allowFilter", "allowAnySHA1InWant"):      # as GitHub has it: install.sh then gets only the files it needs
            self.git("config", f"uploadpack.{name}", "true")
        head = self.get()
        self.assertEqual(self.git("config", "remote.origin.partialclonefilter", place=self.place), "blob:none")
        self.write_new()
        (self.origin / "raycast/next.sh").unlink()
        (self.origin / "raycast/forward.sh").write_text("# new, and git would get it only when it is needed\n")
        self.release(NEW)
        away = self.origin.with_name("away")
        self.program("git", f'case "$*" in *" merge "*) echo "no internet" >&2; rm "{self.place}/src/dekko/notes.py"; exit 1 ;; esac; exec /usr/bin/git "$@"')
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("Nothing was changed:\nno internet", self.said)
        self.assertUntouched(head)
        self.program("git", f'case "$*" in *" merge "*) mv "{self.origin}" "{away}" ;; esac; exec /usr/bin/git "$@"')
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        self.assertEqual(self.installed(), NEW)
        self.program("git", 'exec /usr/bin/git "$@"')
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 0, self.said)      # there is still no internet
        self.assertUntouched(head)

    def test_an_interrupted_beginning_can_be_finished(self):
        self.program("git", 'case "$*" in *" checkout "*) echo "no internet" >&2; exit 1 ;; esac; exec /usr/bin/git "$@"')
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 1)
        self.assertIn("Run this again to finish", self.said)
        self.assertFalse((self.place / "dekko").exists() or self.link.exists())
        self.program("git", 'exec /usr/bin/git "$@"')
        self.write_new()
        self.release(NEW)      # and in the meantime there is another one
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 0, self.said)
        self.assertIn("Finishing what was interrupted", self.said)
        self.assertEqual(self.run_it(self.link, "--version"), 0, self.said)
        self.assertIn(NEW, self.said)
        self.assertEqual(self.git("status", "--porcelain", place=self.place), "")
        self.assertEqual(self.run_it(self.link, "update"), 0, self.said)

    def test_a_folder_of_somebody_else_is_not_filled(self):
        self.place.mkdir()
        self.git("init", "--quiet", place=self.place)
        (self.place / "theirs").write_text("theirs")
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 1)
        self.assertEqual(sorted(path.name for path in self.place.iterdir()), [".git", "theirs"])

    def test_phonebox_has_moved_on(self):
        self.get()
        self.box.version = "0.99.1"
        self.assertEqual(self.run_it(self.link, "install"), 1)
        self.assertIn("add --untested", self.said)
        self.write_new()
        (self.origin / "src/dekko/pages.py").write_text("raise SystemExit('this one is broken')\n")
        self.release(NEW)
        phonebox = self.origin / "src/dekko/phonebox.py"
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn(f"Dekko {NOW} runs.", self.said, "it ran with this PhoneBox before, so it comes back")
        self.git("checkout", "--quiet", "HEAD~1", "--", "src/dekko/pages.py")
        phonebox.write_text(phonebox.read_text().replace('TESTED = (', 'TESTED = ("0.99", '))
        (self.origin / "src/dekko/__init__.py").write_text('__version__ = "99.0.1"\n')
        self.release("99.0.1")
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        self.assertNotIn("was not tested with", self.said)
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 0, self.said)
        self.assertIn(f"This is PhoneBox 0.99.1, which Dekko {NOW} was not tested with.", self.said)
        self.assertEqual(self.run_it(self.link, "install"), 0, "who said yes to 0.99 is not asked again")
        self.box.version = "1.0.0"
        self.assertEqual(self.run_it(self.link, "install"), 1, "but for another one")

    def test_going_back_to_a_version_that_does_not_know_a_setting(self):
        self.get()
        self.write_new()
        config = self.origin / "src/dekko/config.py"
        config.write_text(config.read_text().replace('    "updates": {', '    "later": True,\n    "updates": {'))
        self.release(NEW)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 0, self.said)
        chosen = json.loads(self.home.config.read_text())
        self.home.write_config({**chosen, "later": False})
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 1)
        self.assertIn("later: no such setting", self.said)
        self.assertIn(f"Nothing is different from before: Dekko {NEW} runs.", self.said)
        self.assertEqual(self.installed(), NEW)
        self.home.write_config(chosen)
        self.assertEqual(self.run_it(self.link, "rollback", "--yes"), 0, self.said)
        self.assertEqual(self.installed(), NOW)

    def test_asks_phonebox_before_it_begins(self):
        head = self.get()
        self.write_new()
        self.release(NEW)
        self.box.__exit__()
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("PhoneBox does not answer", self.said)
        self.assertUntouched(head)

    def test_the_folder_of_somebody_who_works_in_it(self):
        self.get()
        self.write_new()
        self.release(NEW)
        readme = self.place / "README.md"
        before = readme.read_text()
        readme.write_text("mine")
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("You changed Dekko's own files", self.said)
        self.assertEqual(readme.read_text(), "mine")
        readme.write_text(before)
        self.git("switch", "--quiet", "-c", "idea", place=self.place)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("is not on the branch main", self.said)
        self.git("switch", "--quiet", "main", place=self.place)
        self.git("commit", "--quiet", "--allow-empty", "-m", "mine", place=self.place)
        self.assertEqual(self.run_it(self.link, "update", "--yes"), 1)
        self.assertIn("has commits of its own", self.said)
        self.assertEqual(self.installed(), NOW)
        self.git("switch", "--quiet", "idea", place=self.place)
        self.run_it(self.link, "update")
        self.assertNotIn("[y/N]", self.said, "nobody is asked for a yes that leads to nothing")

    def test_with_homebrew(self):
        """As it is there: a folder for each version, opt/dekko for the newest, and a `brew` that is made up."""
        prefix = self.home.path / "homebrew"
        old, new, link = prefix / f"Cellar/dekko/{NOW}/libexec", prefix / f"Cellar/dekko/{NEW}/libexec", prefix / "bin/dekko"
        shutil.copytree(self.origin, old, ignore=shutil.ignore_patterns(".git"))
        (old / "CHANGELOG.md").rename(old.parent / "CHANGELOG.md")      # Homebrew does that
        for place, goal in ((link, prefix / "opt/dekko/libexec/dekko"), (prefix / "opt/dekko", old.parent)):
            place.parent.mkdir(exist_ok=True)
            place.symlink_to(goal)
        brew, asked, offered = prefix / "bin/brew", prefix / "asked", prefix / "offered"
        brew.write_text(f"""#!/bin/sh
echo "$@" >> "{asked}"
[ "$1" = info ] && printf '{{"formulae": [{{"versions": {{"stable": "%s"}}}}]}}' "$(cat "{offered}")"
[ "$1" = upgrade ] && [ -d "{new}" ] && ln -sfn "{new.parent}" "{prefix}/opt/dekko"
[ ! -e "{prefix}/broken" ] || {{ echo "no network" >&2; exit 1; }}
""")
        brew.chmod(0o755)
        offered.write_text(NOW)
        self.assertEqual(self.run_it(link, "install"), 0, self.said)
        self.assertEqual(self.run_it(link, "update"), 0, self.said)
        self.assertIn("is the newest version", self.said)
        self.assertFalse(asked.exists(), "brew has nothing to do")

        shutil.copytree(old.parent, new.parent)      # what the formula of the next version will put there
        self.write_new(new)
        packed = io.BytesIO()
        with zipfile.ZipFile(packed, "w") as pack:
            for file in new.rglob("*"):
                if file.is_file():
                    pack.write(file, f"dekko-{NEW}/{file.relative_to(new)}")
            pack.write(new.parent / "CHANGELOG.md", f"dekko-{NEW}/CHANGELOG.md")
            pack.writestr(f"dekko-{NEW}/.hidden", "Homebrew leaves this out")
        for name in ("README.md", "LICENSE"):
            (new / name).rename(new.parent / name)
        self.release(NEW, archive=packed.getvalue())
        self.assertEqual(self.run_it(link, "update"), 1)
        self.assertFalse(asked.exists(), "not before the yes")
        for there in (NOW, "98.0.0"):      # the newest one of Homebrew is not yet the one that was shown
            offered.write_text(there)
            asked.write_text("")
            self.assertEqual(self.run_it(link, "update", "--yes"), 1)
            self.assertIn(f"Homebrew does not have {NEW} yet, only {there}.", self.said)
            self.assertEqual(asked.read_text(), "update --quiet\ninfo --json=v2 --formula dekko\n")
        offered.write_text(NEW)
        (prefix / "broken").write_text("")
        self.assertEqual(self.run_it(link, "update", "--yes"), 1)
        self.assertIn("no network", self.said)
        self.assertEqual(self.installed(), NOW)
        (prefix / "broken").unlink()

        planted, good = new / "src/dekko/planted.py", (new / "src/dekko/cli.py").read_bytes()
        for spoil, mend, name in ((lambda: planted.write_text(""), planted.unlink, "planted.py"),
                                  (lambda: (new / "src/dekko/cli.py").write_text("print('bad')"), lambda: (new / "src/dekko/cli.py").write_bytes(good), "cli.py"),
                                  (lambda: (new / "src/dekko/cli.py").unlink(), lambda: (new / "src/dekko/cli.py").write_bytes(good), "cli.py")):
            spoil()
            self.assertEqual(self.run_it(link, "update", "--yes"), 1)
            self.assertIn(f"What Homebrew brought is not what was signed: src/dekko/{name} is different", self.said)
            self.assertNotIn("bad\n", self.said)
            self.assertEqual(self.installed(), NOW)
            mend()
            (prefix / "opt/dekko").unlink()
            (prefix / "opt/dekko").symlink_to(old.parent)
        self.assertEqual(self.run_it(link, "update", input="y\n"), 0, self.said)
        self.assertIn("- Something new", self.said)
        self.assertEqual(self.installed(), NEW)
        self.assertEqual(self.run_it(link, "rollback", "--yes"), 0, self.said)
        self.assertIn("Homebrew itself cannot go back", self.said)
        self.assertEqual(self.installed(), NOW, "what runs is the older one")
        self.assertEqual(self.run_it(link, "rollback", "--yes"), 1)
        self.assertEqual(self.run_it(link, "update", input="y\n"), 0, self.said)      # as after a `brew upgrade` by hand
        self.assertIn(f"What runs and what is on your phone is still {NOW}", self.said)
        self.assertEqual(self.installed(), NEW)

        self.assertEqual(self.run_it(link, "demo", "--build-only"), 0, self.said)
        self.assertFalse((new / "build").exists(), "Homebrew's folder is not for files of ours")
        self.assertEqual(self.run_it(link, "uninstall"), 0, self.said)
        self.assertIn("brew uninstall dekko", self.said)

    def test_a_folder_of_your_own(self):
        self.assertEqual(self.run_it("bash", "-c", f"cd '{self.home.path}' && exec bash '{ROOT / 'install.sh'}'", DEKKO_DIR="mine"), 0, self.said)
        self.assertEqual(os.path.realpath(self.link), os.path.realpath(self.home.path / "mine/dekko"))

    def test_leaves_what_is_not_its_own(self):
        self.place.mkdir()
        (self.place / "file").write_text("mine")
        self.assertEqual(self.run_it("bash", ROOT / "install.sh"), 1)
        self.assertIn("is not Dekko", self.said)
        self.assertEqual([item.name for item in self.place.iterdir()], ["file"])

    def test_a_copy_without_git_says_so(self):
        shutil.copytree(self.origin, self.place, ignore=shutil.ignore_patterns(".git"))
        self.assertEqual(self.run_it(self.place / "dekko", "update", "--yes"), 1)
        self.assertIn("came neither with git nor with an installer", self.said)
        self.assertEqual(self.run_it(self.place / "dekko", "update", "--check"), 0, self.said)


if __name__ == "__main__":
    unittest.main()
