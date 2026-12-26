"""What runs, and what started it."""
import os
from pathlib import Path


def _all():
    """(number, name, number of the one that started it) of each process, the newest first."""
    found = []
    for path in Path("/proc").glob("[0-9]*/stat"):
        try:
            text = path.read_text(errors="replace")
        except OSError:      # it has ended
            continue
        name, rest = text[text.index("(") + 1:text.rindex(")")], text[text.rindex(")") + 2:].split()
        found.append((int(rest[19]), int(path.parent.name), name, int(rest[1])))
    return [item[1:] for item in sorted(found, reverse=True)]


def parents():
    return {process: parent for process, _, parent in _all()}


def named(name):
    return [process for process, its, parent in _all() if its == name and parent > 1]


def _texts(process, what):
    try:
        return Path(f"/proc/{process}/{what}").read_bytes().decode(errors="replace").split("\0")
    except OSError:      # it has ended, or belongs to somebody else
        return []


def words(process):
    """What it was started with."""
    return _texts(process, "cmdline")


def folder(process):
    """The one it works in."""
    try:
        return os.readlink(f"/proc/{process}/cwd")
    except OSError:
        return None


def environment(process):
    return dict(pair.split("=", 1) for pair in _texts(process, "environ") if "=" in pair)
