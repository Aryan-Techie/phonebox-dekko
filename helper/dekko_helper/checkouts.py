"""Where an AI session works: the repository, its branch and the folder. Two sessions in two checkouts of one project look
the same without them. Git is not started for this: .git says it all."""
import os
import stat
from pathlib import Path

from . import part


def every(agent):
    """{number of the process: what is known of its folder}, for the sessions PhoneBox lists itself. None: no answer."""
    work = agent.json("work")
    if work is None:
        return None
    places = {item["pid"]: part("processes").folder(item["pid"]) for item in work.get("sessions") or [] if item.get("pid")}
    return {str(process): about(place) for process, place in places.items() if place}


def about(place, home=None):
    home = Path(home or Path.home())
    place = Path(place)
    found = {"folder": "~/" + place.relative_to(home).as_posix() if home in place.parents else str(place)}
    for folder in (place, *place.parents):
        if folder == home or folder == folder.parent:      # a repository of all your settings is not the project
            break
        git = folder / ".git"
        if not git.is_dir():
            there = _first_line(git)      # a worktree, or a submodule: the real one is elsewhere
            if not there.startswith("gitdir: "):
                continue
            git = folder / there[8:]
        head = _first_line(git / "HEAD")
        if head:
            return {**found, "repo": _name(git, folder), **_branch(head)}
    return found


def _name(git, folder):
    """A worktree has a folder with any name, and belongs to a repository with a better one."""
    common = _first_line(git / "commondir")
    if not common:
        return folder.name
    common = Path(os.path.normpath(git / common))
    return common.parent.name if common.name == ".git" else common.name.removesuffix(".git")


def _branch(head):
    if head.startswith("ref: refs/heads/"):
        name = head[16:]
        return {} if name == ".invalid" else {"branch": name[:120]}      # so says a repository that keeps its branches in tables
    return {"branch": head[:7]} if len(head) in (40, 64) and all(letter in "0123456789abcdef" for letter in head) else {}


def _first_line(path):
    try:
        if not stat.S_ISREG(path.stat().st_mode):
            return ""
        with open(path, "rb") as file:
            return file.read(4096).decode(errors="replace").split("\n")[0].strip()
    except (OSError, ValueError):
        return ""
