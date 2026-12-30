"""Where things are, and the few file helpers the installer and all kinds of computer share."""
import os
import shutil
import sys
import time
from importlib.util import cache_from_source
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if sys.platform == "win32":
    CONFIG_DIR = Path(os.environ["APPDATA"]) / "Dekko"
    SHARE = Path(os.environ["LOCALAPPDATA"]) / "Dekko" / "data"
else:
    CONFIG_DIR = Path("~/.config/dekko").expanduser()
    SHARE = Path("~/.local/share/dekko").expanduser()
TOKEN_FILE = CONFIG_DIR / "todoist-token"


class InstallError(Exception):
    """Something the user has to do first. The text says what."""


class UntestedPhoneBox(InstallError):
    """A PhoneBox this Dekko does not know. `about` says so without the way out, which differs between the terminal and the settings page."""

    def __init__(self, about, version):
        super().__init__(f"{about} To try it anyway, add --untested.")
        self.about, self.version = about, version


def same(one, other):
    """Two names of one place: a home folder may have been moved to another drive and be only a link."""
    try:
        return os.path.samefile(one, other)
    except OSError:
        return False


# how the user calls this: `dekko` when an installer or Homebrew has put it on the path, ./dekko in the folder it was cloned to
if sys.platform == "win32":
    ME = "dekko" if same(ROOT, SHARE.parent / "app") else "py dekko"
else:
    ME = "dekko" if Path(sys.argv[0]).is_symlink() or Path(shutil.which("dekko") or ".").resolve() == ROOT / "dekko" else "./dekko"


def patiently(do, tries=40):
    """Windows refuses to replace or delete a file while another program looks at it, such as a virus scanner. That is soon over."""
    while True:
        try:
            return do()
        except PermissionError:
            tries -= 1
            if sys.platform != "win32" or not tries:
                raise
            time.sleep(.05)


def write_private(path, text):
    """A file only the user can read, written whole or not at all."""
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".new")
    with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as file:
        file.write(text)
    patiently(lambda: part.replace(path))


def remove_folder(path):
    if path.exists():
        patiently(lambda: shutil.rmtree(path))


def forget_compiled(source):
    """What Python compiled from the file that was here before. If that one had the same size and second, it would take it for this one."""
    try:
        os.unlink(cache_from_source(source))
    except OSError:
        pass      # there is none, or Windows has it in use


def copy_file(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)
    if target.suffix == ".py":
        forget_compiled(target)


def copy_helper(lib, system):
    """The helper in Python, without the halves that are for the other systems. A tap in the meantime still finds all of it."""
    ours, folder = ROOT / "helper/dekko_helper", lib / "dekko_helper"
    parts = {source.relative_to(ours) for part in (".", system) for source in (ours / part).glob("*.py")}
    for part in sorted(parts):
        patiently(lambda: copy_file(ours / part, folder / part))
    for old in folder.rglob("*.py"):
        if old.relative_to(folder) not in parts:
            patiently(old.unlink)


def tilde(path):
    """As short as it can be and still be pasted. On Windows only some programs know what ~ is."""
    home = str(Path.home())
    return "~" + str(path)[len(home):] if str(path).startswith(home + "/") and sys.platform != "win32" else str(path)
