"""Where things are, and the few file helpers the installer and both kinds of computer share."""
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG_DIR = Path("~/.config/dekko").expanduser()
TOKEN_FILE = CONFIG_DIR / "todoist-token"
SHARE = Path("~/.local/share/dekko").expanduser()


class InstallError(Exception):
    """Something the user has to do first. The text says what."""


# how the user calls this: `dekko` when install.sh or Homebrew has put it on the path, ./dekko in the folder it was cloned to
ME = "dekko" if Path(sys.argv[0]).is_symlink() or Path(shutil.which("dekko") or ".").resolve() == ROOT / "dekko" else "./dekko"


def write_private(path, text):
    """A file only the user can read, written whole or not at all."""
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".new")
    with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as file:
        file.write(text)
    part.replace(path)


def copy_file(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def copy_helper(lib, system):
    """The helper in Python, without the half that is for the other system."""
    folder = lib / "dekko_helper"
    if folder.exists():
        shutil.rmtree(folder)
    for part in (".", system):
        for source in sorted((ROOT / "helper/dekko_helper" / part).glob("*.py")):
            copy_file(source, folder / part / source.name)


def tilde(path):
    home = str(Path.home())
    return "~" + str(path)[len(home):] if str(path).startswith(home + "/") else str(path)
