"""Commands of the user's own. A tap starts one and a hold ends it; the phone shows a dot while it runs, and how it ended.

PhoneBox ends whatever it started after 20 seconds, so a command runs in a unit of its own, beside a second `dekko-linux`
that waits for it. That one holds a lock on a file with the command's id for as long: a lock is gone when its holder is,
whatever happened to it.
"""
import fcntl
import os
import pwd
import signal
import subprocess
import sys
import time

from ..common import STATE, keep_small, private
from .programs import launch


def _file(id, ending):
    return STATE / f"run-{id}.{ending}"


def _holder(id):
    """The process that waits for this command, while it runs."""
    try:
        with open(_file(id, "lock"), encoding="ascii") as file:
            try:
                fcntl.flock(file, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError:
                return int(file.read() or 0)
    except (OSError, ValueError):
        pass
    return None


def is_running(id):
    return _holder(id) is not None


def start(id):
    if not is_running(id):
        launch([sys.argv[0], "run", id], "run-" + id)


def stop(id):
    """Asks everything the command started to end, and after five seconds no longer asks."""
    runner = _holder(id)
    if not runner:
        return
    group = os.getpgid(runner)
    os.killpg(group, signal.SIGTERM)
    end = time.monotonic() + 5
    while is_running(id):
        if time.monotonic() > end:
            return os.killpg(group, signal.SIGKILL)
        time.sleep(.1)


def run(item, agent, changed):
    """Runs it and waits. `changed` is called when it has started and when it has ended. The command goes through the
    user's own shell as at login, so that it finds the programs it finds in the terminal."""
    _file(item["id"], "lock").parent.mkdir(parents=True, exist_ok=True)
    stopped = []
    with open(_file(item["id"], "lock"), "a+", encoding="ascii", opener=private) as lock:
        for _ in range(10):      # somebody who looks whether it runs holds the lock for a moment too
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                time.sleep(.02)
        else:
            return
        lock.truncate(0)
        lock.write(str(os.getpid()))
        lock.flush()
        signal.signal(signal.SIGTERM, lambda *_: stopped.append(True))      # meant for the command. This one still has to say that it ended
        shell = pwd.getpwuid(os.getuid()).pw_shell or "/bin/sh"
        with open(_file(item["id"], "log"), "w", encoding="utf-8", opener=private) as log:
            keep_small(log)
            try:
                command = subprocess.Popen([shell, "-lc", item["run"]], cwd=os.path.expanduser("~"), stdin=subprocess.DEVNULL, stdout=log, stderr=log)
                changed()
                ok = command.wait() == 0
            except OSError as error:
                print(error, file=log)
                ok = False
    if not stopped:
        agent.push("ran", {"id": item["id"], "ok": ok})
    changed()
