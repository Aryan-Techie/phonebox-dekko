"""Starts what has to keep running when you sign in, and starts it again if it fails. Windows has nothing of its own for
this that works without an administrator."""
import json
import subprocess
import time
from ctypes import byref
from ctypes import wintypes as w

from ..common import HOME, STATE, log
from . import events, jobs
from .api import function

AGENTS = HOME / "agents.json"      # what the installer wants to run: {name: [program, words]}
STOP, KEEPER = "stop", "keeper"
AGAIN = 30      # s until something that failed is started once more


def job_of(name):
    return "agent-" + name


class Agent:
    def __init__(self, name, words):
        self.name, self.words, self.process, self.due = name, words, None, 0
        self.job = jobs.Job.new(job_of(name), ends_with_us=True)

    def start(self):
        self.due = None
        with open(STATE / f"{self.name}.log", "a", encoding="utf-8") as file:
            try:
                self.process = subprocess.Popen(self.words, stdin=subprocess.DEVNULL, stdout=file, stderr=file, cwd=HOME, creationflags=0x08000000 | 0x4000)      # no window, and after what you do
            except OSError as error:
                print(error, file=file)
                self.due = time.monotonic() + AGAIN
                return
        self.job.take(int(self.process._handle))

    def ended(self):
        code, self.process = self.process.wait(), None
        if code:
            self.due = time.monotonic() + AGAIN


def run():
    only = jobs.Job.new(KEEPER)
    if not only:
        return log("already running")
    only.take()
    stop, agents = events.Event(STOP), [Agent(*one) for one in json.loads(AGENTS.read_text(encoding="utf-8")).items()]
    wait = function("kernel32", "WaitForMultipleObjects", w.DWORD, w.DWORD, w.LPVOID, w.BOOL, w.DWORD)
    while True:
        for agent in agents:
            if agent.due is not None and agent.due <= time.monotonic():
                agent.start()
        running, due = [agent for agent in agents if agent.process], [agent.due for agent in agents if agent.due is not None]
        handles = (w.HANDLE * (1 + len(running)))(stop.handle, *(int(agent.process._handle) for agent in running))
        which = wait(len(handles), byref(handles), False, max(0, int((min(due) - time.monotonic()) * 1000) + 1) if due else 0xFFFFFFFF)
        if which == 0:
            return      # and with this program its jobs end, and what is in them
        if which <= len(running):
            running[which - 1].ended()
