"""The window an AI session runs in. The phone sends the number of the session's process, and only one that PhoneBox lists
itself is looked for."""
import os
import re
import shutil
import subprocess
from pathlib import Path

from . import part
from .common import fail

FOLDERS = os.pathsep.join([os.environ.get("PATH", ""), str(Path.home() / ".local/bin"), str(Path.home() / ".cargo/bin"), "/usr/local/bin"])


def show(process, agent):
    session = next((item for item in (agent.json("work") or {}).get("sessions") or [] if item.get("pid") == process), None)
    if not session:
        fail(f"There is no AI session {process}.")
    screen = part("desktop").find()
    if not screen:
        fail("Dekko cannot show windows on this desktop.")
    windows = screen.windows()
    place = part("processes").folder(process)
    folders = Path(place).parts[:0:-1] if place else [session.get("project")]

    def distance(window):
        """One program often has all its windows, a terminal or VS Code: the title tells which, by the session's title or by
        the folder it works in, the deepest first. Else it is the one used last."""
        words = re.split(r" [-–—•] ", re.sub(r" \(\w+\)| \[[^\]]*\]", "", window.title))      # "page.js - tide-clock (Workspace) - Visual Studio Code"
        if session.get("title") and session["title"] in window.title:
            return -1, window.order
        return next((number for number, name in enumerate(folders) if name in words), len(folders)), window.order

    def bring_to_front(start):
        for one in started_by(start, part("processes").parents()):
            mine = [window for window in windows if window.process == one]
            if mine:
                screen.show(min(mine, key=distance))
                return True
        return False

    if not bring_to_front(process) and not any(map(bring_to_front, viewers(part("processes").environment(process)))):
        fail("No window shows this session.")


def started_by(process, parents):
    """The process, what started it, what started that, and so on."""
    seen = []
    while process and process > 1 and process not in seen:
        seen.append(process)
        process = parents.get(process)
    return seen


def viewers(values):
    """tmux and herdr keep sessions in a program of their own, away from any window, and leave a pane's number in its environment.
    They are asked to show that pane. What comes back are the programs that show it, each in some window."""
    pane, socket, tmux = values.get("TMUX_PANE"), values.get("TMUX", "").split(",")[0], shutil.which("tmux", path=FOLDERS)
    if pane and socket and tmux:
        def ask(*words):
            return [line.split(" ", 3) for line in _output([tmux, "-S", socket, *words]).splitlines()]
        session = ask("display-message", "-p", "-t", pane, "#{session_id}")
        if not session:
            return []
        ask("select-window", "-t", pane, ";", "select-pane", "-t", pane)
        clients = sorted((line for line in ask("list-clients", "-F", "#{client_activity} #{client_pid} #{session_id} #{client_name}") if len(line) == 4), reverse=True)
        mine = [client for client in clients if client[2] == session[0][0]]
        if clients and not mine:      # it shows another session: let it show this one
            mine = clients[:1]
            ask("switch-client", "-c", mine[0][3], "-t", pane)
        return [int(client[1]) for client in mine]
    pane, socket, herdr = values.get("HERDR_PANE_ID"), values.get("HERDR_SOCKET_PATH"), shutil.which("herdr", path=FOLDERS)
    if pane and socket and herdr:
        if '"result"' not in _output([herdr, "agent", "focus", pane], HERDR_SOCKET_PATH=socket) and values.get("HERDR_TAB_ID"):      # it does not take this program for an agent
            _output([herdr, "tab", "focus", values["HERDR_TAB_ID"]], HERDR_SOCKET_PATH=socket)
        return [viewer for viewer in part("processes").named("herdr") if _herdr_shows(viewer, socket)]
    return []


def _herdr_shows(viewer, socket):
    """A herdr with a name keeps its socket in sessions/NAME, and whoever looks at it was started with that name."""
    words, own = part("processes").words(viewer), part("processes").environment(viewer).get("HERDR_SOCKET_PATH")
    if own:
        return own == socket
    folder, named = Path(socket).parent, "--session" in words or "attach" in words
    return named and folder.name in words if folder.parent.name == "sessions" else not named


def _output(words, **values):
    try:
        return subprocess.run(words, env={**os.environ, **values}, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=3).stdout
    except (OSError, subprocess.SubprocessError):
        return ""
