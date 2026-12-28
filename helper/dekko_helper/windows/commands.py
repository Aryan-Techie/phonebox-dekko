"""Commands of the user's own. A tap starts one and a hold ends it; the phone shows a dot while it runs, and how it ended.

A second one of this program waits for the command. It puts itself into a job first, and so everything the command starts
is in there as well: that is how a hold finds all of it.
"""
import ctypes
import os
import subprocess
import sys
import time
from ctypes import wintypes as w

from ..common import STATE, keep_small, private
from . import desktop, events, jobs
from .api import function

NO_WINDOW = 0x08000000


def _name(id):
    return "run-" + id


def is_running(id):
    return jobs.is_running(_name(id))


def start(id):
    if not is_running(id):
        subprocess.Popen([*sys.orig_argv[:1 - len(sys.argv)], "run", id], cwd=os.path.expanduser("~"), creationflags=NO_WINDOW, close_fds=True)


def stop(id):
    """Asks everything the command started to end, and after five seconds no longer asks."""
    job = jobs.Job.find(_name(id))
    if not job:
        return
    events.tell(_name(id) + "-stop")
    _ask_to_end(job.processes())
    end = time.monotonic() + 5
    while job.processes():
        if time.monotonic() > end:
            job.end()
            break
        time.sleep(.1)
    job.close()


def _ask_to_end(processes):
    """What Ctrl+C does in a terminal, and what a click on the cross does to a window."""
    attach, free = function("kernel32", "AttachConsole", w.BOOL, w.DWORD), function("kernel32", "FreeConsole", w.BOOL)
    function("kernel32", "SetConsoleCtrlHandler", w.BOOL, ctypes.c_void_p, w.BOOL)(None, True)      # not meant for this program
    free()
    for process in processes:
        if attach(process):      # all that share this console hear it
            function("kernel32", "GenerateConsoleCtrlEvent", w.BOOL, w.DWORD, w.DWORD)(0, 0)
            time.sleep(.05)
            free()
    for window in desktop.handles():
        if desktop.process_of(window) in processes:
            desktop.Desktop.close(None, desktop.Window(window, "", "", 0, False))


def run(item, agent, changed):
    """Runs it and waits. `changed` is called when it has started and when it has ended."""
    job = jobs.Job.new(_name(item["id"]))
    if not job:
        return
    job.take()
    stopped = events.Event(_name(item["id"]) + "-stop")
    STATE.mkdir(parents=True, exist_ok=True)
    with open(STATE / f"run-{item['id']}.log", "w", encoding="utf-8", opener=private) as log:
        keep_small(log)
        try:
            command = subprocess.Popen(f'"{os.environ["COMSPEC"]}" /d /s /c "{item["run"]}"', cwd=os.path.expanduser("~"), stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                creationflags=NO_WINDOW)
            changed()
            ok = command.wait() == 0
        except OSError as error:
            print(error, file=log)
            ok = False
    if not stopped.is_set():
        agent.push("ran", {"id": item["id"], "ok": ok})
    job.close()
    changed()
