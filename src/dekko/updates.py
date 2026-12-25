"""New versions: looks for one when asked, proves that it is Dekko's, and can go back to the one before.

Nothing here runs by itself. A release on GitHub carries three files (tools/release.py makes them):
  release.json       the version, its date, its commit, the checksum of its archive, and what is new
  release.json.sig   a signature over it, made with a key that is not on GitHub. release.pub holds the other half
  dekko-X.Y.Z.zip    the archive
Nothing of a release is shown, unpacked or run before the signature fits. Then the way Dekko came decides how the code gets here:
  git         the commit that release.json names, and only if nothing else than new commits lies between
  Homebrew    `brew upgrade`, which compares the checksum in its formula
  Windows     the archive, compared with the checksum in release.json, and its own install.ps1
If the new version cannot be installed, the one before comes back by itself. `dekko rollback` does the same later.
"""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from . import __version__, config, installer, phonebox, signature
from .common import ME, ROOT, SHARE, InstallError, patiently, remove_folder, tilde, write_private
from .computer import computer

RELEASES = os.environ.get("DEKKO_RELEASES", "https://github.com/Aryan-Techie/phonebox-dekko/releases")      # another place still needs the signature
KEYS = Path(__file__).with_name("release.pub")      # one in each line, so that a next one can come before the last one goes
PURPOSE = "dekko-release"
STATE = SHARE / "state" / "updates.json"
PREVIOUS = SHARE / "previous"      # the version from before, where git does not keep it
BEFORE = "refs/dekko/before"
MOST, MOST_ARCHIVE = 128 * 1024, 64 * 1024 * 1024
A_DAY = 24 * 3600
HOW, PROBLEMS = "https://dekko.aroice.in/#install", "https://github.com/Aryan-Techie/phonebox-dekko/issues"


class UpdateError(InstallError):
    """There was no update. The text says why, and that nothing was changed."""


# ---- what is new

def number(version):
    return tuple(map(int, version.split(".")))


def newest():
    """What the newest release says about itself, after its signature was checked."""
    text, proof = (get(f"latest/download/{name}", MOST) for name in ("release.json", "release.json.sig"))
    release = read(text, proof)
    remember(checked=int(time.time()), release=release)
    return release


def read(text, proof):
    try:
        signature.check(text, proof, KEYS.read_text(encoding="ascii").splitlines(), PURPOSE)
    except signature.BadSignature:
        raise UpdateError("The newest release is not signed with Dekko's key, so Dekko leaves it alone. Nothing was changed. "
                          f"Please report it: {PROBLEMS}") from None
    try:
        release = json.loads(text)
        fine = (release["name"] == "dekko" and re.fullmatch(r"\d+\.\d+\.\d+", release["version"]) and re.fullmatch(r"\d{4}-\d\d-\d\d", release["date"])
                and re.fullmatch("[0-9a-f]{40}", release["commit"]) and re.fullmatch("[0-9a-f]{64}", release["archive"]["sha256"])
                and 0 < release["archive"]["size"] <= MOST_ARCHIVE and isinstance(release["news"], str))
    except (ValueError, KeyError, TypeError):
        fine = False
    if not fine:
        raise UpdateError(f"This Dekko cannot read what the newest release says about itself. Nothing was changed. Get Dekko anew: {HOW}")
    return release


def get(path, most):
    """The address says nothing about who asks, and nor does anything else of the request."""
    if computer.NAME == "PC":
        from dekko_helper.windows.trust import fetch
    else:
        fetch = urllib.request.urlopen
    try:
        with fetch(urllib.request.Request(f"{RELEASES}/{path}"), timeout=20) as answer:
            content = answer.read(most + 1)
    except urllib.error.HTTPError as error:
        raise UpdateError(f"GitHub has no {path.rpartition('/')[2]} for the newest release ({error.code}). It may be on its way. Nothing was changed.") from None
    except OSError as error:
        raise UpdateError(f"GitHub does not answer ({getattr(error, 'reason', error)}). Nothing was changed.") from None
    if len(content) > most:
        raise UpdateError(f"{path.rpartition('/')[2]} is larger than it can be. Nothing was changed.")
    return content


def known():
    """What the last look found, without asking anybody: {"checked": when, "release": {...}, "skip": a version you went back from}"""
    try:
        return json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def remember(**what):
    write_private(STATE, json.dumps({**known(), **what}))


def notice():
    """The newer version the last look found: {version, date, news}, or None. Not the one you went back from."""
    found = known()
    release = found.get("release") or {"version": __version__}
    if number(release["version"]) <= number(__version__) or release["version"] == found.get("skip"):
        return None
    return {"version": release["version"], "date": release["date"], "news": news(release)}


def look_if_wanted(chosen):
    """For the settings page when it opens: at most once a day, and only if `updates.check` is on."""
    if chosen["updates"]["check"] and not 0 <= time.time() - known().get("checked", 0) < A_DAY:
        remember(checked=int(time.time()))      # also when nobody answers: not again before tomorrow
        newest()


def news(release):
    return news_since(release["news"], __version__) or release["news"]


def news_since(changelog, version):
    """The parts of the changelog above the one for this version."""
    parts = re.split(r"^(?=## )", changelog, flags=re.M)[1:]
    newer = [part.strip() for part in parts[:next((i for i, part in enumerate(parts) if part.startswith(f"## {version} ")), 0)]]
    return "\n\n".join(newer)


# ---- the two commands

def update(yes=False, check=False, only=None, say=print):
    """Says what is new, and after a yes brings it here."""
    way, installed = None if check else how(), installer.read_state().get("version")
    release = newest()
    if only and only != release["version"]:
        raise UpdateError(f"The newest version is {release['version']}, not {only}. Nothing was changed.")
    if number(release["version"]) <= number(__version__):
        say(f"Dekko {__version__} is the newest version.")
        if installed and installed != __version__ and not check:      # somebody has pulled or upgraded by hand, or gone back with Homebrew
            changelog = next(folder / "CHANGELOG.md" for folder in (ROOT, ROOT.parent) if (folder / "CHANGELOG.md").exists())      # Homebrew moves it up
            say(f"\nWhat runs and what is on your phone is still {installed}. New since then:\n\n{news_since(changelog.read_text(encoding='utf-8'), installed)}\n")
            if agreed(f"Install {__version__}?", yes, say) and not run_install([sys.executable, str(ROOT / "dekko")]):
                raise InstallError(f"It is not installed; why is above. {installed} still runs. When that is solved: {ME} install")
        return
    say(f"Dekko {release['version']} is out since {release['date']}. You have {__version__}.\n\n{news(release)}\n")
    if check:
        return say(f"Nothing was changed. To get it: {ME} update")
    if installed:      # better now than half way
        phonebox.PhoneBox(config.load()["phonebox"]).version()
    if not agreed(f"Get {release['version']} {way.FROM}" + (" and install it?" if installed else "?"), yes, say):
        return
    switch(lambda: way.forward(release), way.back, installed, release["version"], say)
    remember(skip=None)
    say(f"Dekko {release['version']} is here. To go back to {__version__}: {ME} rollback")


def rollback(yes=False, say=print):
    """Back to the version before the last update."""
    way, installed = how(), installer.read_state().get("version")
    before = way.before()
    if not before or before == __version__ == (installed or __version__):
        raise UpdateError("There is no version to go back to. Dekko keeps the one from before its last update, and there was none yet.")
    if installed:
        phonebox.PhoneBox(config.load()["phonebox"]).version()
    if not agreed(f"Go back from {__version__} to {before}?" + (" Your settings stay as they are." if installed else ""), yes, say):
        return
    way.keep_this()
    switch(way.back, way.forth, installed, before, say)
    way.forget()
    remember(skip=__version__)
    say(f"Dekko {before} is back." + way.STAYS + f" The settings page does not mention {__version__} any more. `{ME} update` still offers it.")


def agreed(question, yes, say):
    if yes:
        return True
    try:
        answer = input(question + " [y/N] ").strip().lower()
    except EOFError:
        raise UpdateError("\nNothing was changed: this needs your yes. Where nobody can answer, add --yes.") from None
    if answer in ("y", "yes"):
        return True
    say("Nothing was changed.")
    return False


def switch(there, back, installed, version, say):
    """Changes the code, and then what is installed with it. `there` changes all or nothing. If the second fails, both come back."""
    command = there()
    if not installed or run_install(command):
        return
    say(f"\nDekko {version} could not be installed; why is above. {installed} comes back.")
    restored = run_install(back())
    raise InstallError(f"Nothing is different from before: Dekko {installed} runs." if restored else
                       f"The code of {installed} is back, but it does not install either; why is above. When that is solved: {ME} install")


def run_install(command):
    """With the code that is there now, not with what this process has loaded."""
    sys.stdout and sys.stdout.flush()
    return subprocess.run([*command, "install"], check=False).returncode == 0


# ---- how the code gets here. Each has:
#   FROM                where from, for the question
#   forward(release)    brings that version, proven, and returns the words that start it. What is there now is kept
#   before()            the version that is kept, or None        forget()    drops it
#   back()              brings the kept version, and returns the words that start it
#   keep_this()         before going back: remembers the version that is there now        forth()    brings that one again

def how():
    if installer.homebrew():
        return Homebrew
    if computer.NAME == "PC" and computer.came_with_installer():
        return Archive
    if (ROOT / ".git").exists():
        return Git
    raise UpdateError(f"{tilde(ROOT)} came neither with git nor with an installer, so it cannot change itself. Nothing was changed. Get Dekko anew: {HOW}")


class Git:
    FROM, STAYS, now = "from GitHub", "", None

    @staticmethod
    def git(*words, wrong="There was no update"):
        done = subprocess.run(["git", "-C", str(ROOT), *words], capture_output=True, text=True, check=False)
        if done.returncode:
            raise UpdateError(f"{wrong}:\n{done.stderr.strip()}")
        return done.stdout.strip()

    @classmethod
    def is_untouched(cls):
        if cls.git("status", "--porcelain", "--untracked-files=no"):
            raise UpdateError(f"You changed Dekko's own files in {tilde(ROOT)}. Commit them, or put them aside with `git stash`, and try again.")
        if cls.git("rev-parse", "--abbrev-ref", "HEAD") != "main":
            raise UpdateError(f"{tilde(ROOT)} is not on the branch main, so somebody works in it. Nothing was changed. To go on: git -C {tilde(ROOT)} switch main")

    @classmethod
    def forward(cls, release):
        cls.is_untouched()
        tag = f"v{release['version']}"
        before = cls.git("rev-parse", "HEAD")
        cls.git("fetch", "--quiet", "--no-tags", "origin", f"refs/tags/{tag}")
        if cls.git("rev-parse", "FETCH_HEAD^{commit}") != release["commit"]:
            raise UpdateError(f"What git brought as {tag} is not the commit that was signed. Nothing was changed. Please report it: {PROBLEMS}")
        cls.git("merge", "--ff-only", "--quiet", release["commit"], wrong=f"{tilde(ROOT)} has commits of its own, so Dekko does not touch it")
        cls.git("update-ref", BEFORE, before)
        return cls.command()

    @classmethod
    def before(cls):
        done = subprocess.run(["git", "-C", str(ROOT), "show", f"{BEFORE}:src/dekko/__init__.py"], capture_output=True, text=True, check=False)
        return version_in(done.stdout)

    @classmethod
    def back(cls):
        cls.git("reset", "--keep", "--quiet", BEFORE)
        return cls.command()

    @classmethod
    def keep_this(cls):
        cls.is_untouched()
        cls.now = cls.git("rev-parse", "HEAD")
        released = subprocess.run(["git", "-C", str(ROOT), "merge-base", "--is-ancestor", BEFORE, "HEAD"], capture_output=True, check=False)
        if released.returncode:
            raise UpdateError(f"{tilde(ROOT)} has moved to something else since the last update, so Dekko does not touch it.")

    @classmethod
    def forth(cls):
        cls.git("reset", "--keep", "--quiet", cls.now)
        return cls.command()

    @classmethod
    def forget(cls):
        cls.git("update-ref", "-d", BEFORE)

    @staticmethod
    def command():
        return [sys.executable, str(ROOT / "dekko")]


class Copy:
    """Where git does not keep it, the version from before is a folder. It is named so only when the newer one is in place."""
    NEXT = PREVIOUS.with_name("previous.new")

    @staticmethod
    def keep(place):
        remove_folder(place)
        shutil.copytree(ROOT, place, ignore=shutil.ignore_patterns("__pycache__", "build", "node_modules"))

    @classmethod
    def is_kept(cls):
        remove_folder(PREVIOUS)
        patiently(lambda: cls.NEXT.replace(PREVIOUS))

    @staticmethod
    def before():
        try:
            return version_in((PREVIOUS / "src/dekko/__init__.py").read_text(encoding="utf-8"))
        except OSError:
            return None

    @staticmethod
    def forget():
        remove_folder(PREVIOUS)


class Homebrew(Copy):
    FROM = "with Homebrew"
    STAYS = f" Homebrew itself cannot go back: the command stays {__version__}, and the next `{ME} install` or Apply brings that again."

    @classmethod
    def forward(cls, release):
        cls.keep(cls.NEXT)
        for words in (["update", "--quiet"], ["upgrade", "--quiet", "dekko"]):
            done = subprocess.run([str(installer.homebrew() / "bin/brew"), *words], capture_output=True, text=True, check=False)
            if done.returncode:
                raise UpdateError(f"There was no update:\n{done.stderr.strip()}")
        root = installer.homebrew() / "opt/dekko/libexec"
        if version_in((root / "src/dekko/__init__.py").read_text(encoding="utf-8")) == __version__:
            raise UpdateError(f"Homebrew does not have {release['version']} yet. It follows within some hours. Nothing was changed.")
        cls.is_kept()
        return [sys.executable, str(root / "dekko")]

    @staticmethod
    def back():
        return [sys.executable, str(PREVIOUS / "dekko")]

    @staticmethod
    def keep_this():
        """It stays where it is."""

    @staticmethod
    def forth():
        return [sys.executable, str(ROOT / "dekko")]


class Archive(Copy):
    FROM, STAYS = "from GitHub", ""
    THIS = SHARE / "this"

    @classmethod
    def forward(cls, release):
        archive = release["archive"]
        content = get(f"download/v{release['version']}/dekko-{release['version']}.zip", archive["size"])
        if len(content) != archive["size"] or hashlib.sha256(content).hexdigest() != archive["sha256"]:
            raise UpdateError("The archive that came is not the one that was signed. Nothing was changed. Try again, and please report it if it stays so: " + PROBLEMS)
        cls.keep(cls.NEXT)
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
            with zipfile.ZipFile(io.BytesIO(content)) as pack:
                pack.extractall(folder)
            command = cls.put(Path(folder, f"dekko-{release['version']}"))
        cls.is_kept()
        return command

    @staticmethod
    def put(folder):
        problem = computer.put_in_place(folder)
        if problem:
            raise UpdateError(f"There was no update: {problem}")
        return computer.new_command()

    @classmethod
    def back(cls):
        return cls.put(PREVIOUS)

    @classmethod
    def keep_this(cls):
        cls.keep(cls.THIS)

    @classmethod
    def forth(cls):
        return cls.put(cls.THIS)

    @classmethod
    def forget(cls):
        for folder in (cls.THIS, PREVIOUS):
            remove_folder(folder)


def version_in(text):
    found = re.search(r'^__version__ = "([\d.]+)"', text or "", re.M)
    return found and found[1]
