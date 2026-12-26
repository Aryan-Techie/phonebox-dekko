"""The window of an AI session: which one is looked for, and that tmux and herdr are asked for the right pane."""
import os
import subprocess
import sys
import tempfile
import unittest
from collections import namedtuple
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from helpers import ROOT

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper import sessions  # noqa: E402

Window = namedtuple("Window", "id title order process")
# 50 is a terminal with three windows, 60 another one. 10 runs in a shell in the first; 20 in tmux, which 30 shows in the second
# 70 is an editor with a window for each folder, and 12 runs in its terminal
PARENTS = {10: 11, 11: 50, 50: 1, 20: 21, 21: 1, 30: 31, 31: 60, 60: 1, 40: 41, 41: 40, 12: 70, 70: 1}
WINDOWS = [Window("a", "notes", 0, 50), Window("b", "* Tide clock", 1, 50), Window("c", "logs", 2, 50), Window("d", "shell", 3, 60),
           Window("e", "● tide-clock.md - notes - Visual Studio Code", 4, 70), Window("f", "page.js - tide-clock - Visual Studio Code", 5, 70),
           Window("g", "work (Workspace) - Visual Studio Code [Administrator]", 6, 70)]
FAKE = """#!/bin/sh
echo "$(basename "$0") $HERDR_SOCKET_PATH $*" >> "$LOG"
case "$*" in *display-message*) echo '$2';; *list-clients*) printf '%s\\n' "$CLIENTS";; *"agent focus w1:p4"*) echo '{"result":{}}';; *agent*) echo '{"error":{}}' >&2;; esac
"""


@unittest.skipIf(os.name == "nt", "tmux and herdr are not on Windows")
class Sessions(unittest.TestCase):
    def setUp(self):
        self.shown, self.environments, self.words, self.places = [], {}, {}, {}
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        for name in ("tmux", "herdr"):
            (self.folder / name).write_text(FAKE)
            (self.folder / name).chmod(0o755)
        self.log = self.folder / "log"
        self.log.touch()
        parts = {
            "desktop": SimpleNamespace(find=lambda: SimpleNamespace(windows=lambda: WINDOWS, show=lambda window: self.shown.append(window.id))),
            "processes": SimpleNamespace(parents=lambda: PARENTS, environment=lambda process: self.environments.get(process, {}), words=lambda process: self.words.get(process, []),
                                         named=lambda name: sorted(self.words), folder=self.places.get),
        }
        for patch in (mock.patch.object(sessions, "part", parts.get), mock.patch.object(sessions, "FOLDERS", str(self.folder)), mock.patch.dict(os.environ, LOG=str(self.log), CLIENTS="")):
            patch.start()
            self.addCleanup(patch.stop)

    def show(self, process, title=None, listed=True, project=None):
        sessions.show(process, SimpleNamespace(json=lambda path: {"sessions": [{"id": "x"}, {"pid": process, "title": title, "project": project}] if listed else []}))
        return self.shown

    def called(self):
        return self.log.read_text().splitlines()

    def test_the_terminal_it_was_started_in(self):
        self.assertEqual(self.show(10), ["a"], "the one used last")
        self.assertEqual(self.show(10, "Tide clock"), ["a", "b"], "its title says which")

    def test_the_window_of_its_folder(self):
        for place, window in (("/home/me/work/tide-clock", "f"), ("/home/me/work/tide-clock/src", "f"), ("/home/me/work/other", "g"), ("/srv", "e"), (None, "e")):
            self.places[12] = place
            self.assertEqual(self.show(12)[-1], window, place)
        self.assertEqual(self.show(12, project="tide-clock")[-1], "f", "Windows says no folder, PhoneBox says its name")
        self.assertEqual(self.show(12, "notes", project="tide-clock")[-1], "e", "the session's title comes first")

    def test_only_what_phonebox_lists(self):
        with self.assertRaises(SystemExit), mock.patch("sys.stderr"):
            self.show(10, listed=False)
        self.assertEqual(self.shown, [])

    def test_no_window_and_a_line_without_an_end(self):
        for process in (20, 40):
            with self.assertRaises(SystemExit), mock.patch("sys.stderr"):
                self.show(process)
        self.assertEqual(self.shown, [])

    def test_tmux_shows_the_pane_first(self):
        self.environments[20] = {"TMUX": "/tmp/tmux-1/default,7,0", "TMUX_PANE": "%3"}
        with mock.patch.dict(os.environ, CLIENTS="100 40 $1 /dev/pts/8\n90 30 $2 /dev/pts/9"):
            self.assertEqual(self.show(20), ["d"])
        self.assertTrue(any(line.endswith("select-window -t %3 ; select-pane -t %3") for line in self.called()), self.called())
        self.assertFalse(any("switch-client" in line for line in self.called()))

    def test_tmux_that_shows_another_session(self):
        self.environments[20] = {"TMUX": "/tmp/tmux-1/default,7,0", "TMUX_PANE": "%3"}
        with mock.patch.dict(os.environ, CLIENTS="90 30 $1 /dev/pts/9"):
            self.assertEqual(self.show(20), ["d"])
        self.assertTrue(any(line.endswith("switch-client -c /dev/pts/9 -t %3") for line in self.called()), self.called())

    def test_herdr_shows_the_pane_first(self):
        self.environments[20] = {"HERDR_PANE_ID": "w1:p4", "HERDR_SOCKET_PATH": "/home/me/.config/herdr/sessions/work/herdr.sock"}
        self.words = {10: ["herdr"], 30: ["herdr", "--session", "work"]}
        self.assertEqual(self.show(20), ["d"])
        self.assertEqual(self.called(), ["herdr /home/me/.config/herdr/sessions/work/herdr.sock agent focus w1:p4"])

    def test_herdr_that_knows_no_such_agent(self):
        self.environments[20] = {"HERDR_PANE_ID": "w1:p9", "HERDR_TAB_ID": "w1:t2", "HERDR_SOCKET_PATH": "/home/me/.config/herdr/herdr.sock"}
        self.words = {30: ["herdr"]}
        self.assertEqual(self.show(20), ["d"])
        self.assertEqual([line.split(" ", 2)[2] for line in self.called()], ["agent focus w1:p9", "tab focus w1:t2"])

    def test_herdr_without_a_name(self):
        self.environments[20] = {"HERDR_PANE_ID": "w1:p4", "HERDR_SOCKET_PATH": "/home/me/.config/herdr/herdr.sock"}
        self.words = {10: ["herdr", "session", "attach", "work"], 30: ["herdr"]}
        self.assertEqual(self.show(20), ["d"])


@unittest.skipUnless(sys.platform.startswith("linux"), "reads /proc")
class Processes(unittest.TestCase):
    def test_what_runs(self):
        from dekko_helper.linux import processes
        with subprocess.Popen(["/bin/sleep", "20"], env={"TMUX_PANE": "%1", "EMPTY": ""}) as child:
            self.addCleanup(child.kill)
            self.assertEqual(processes.parents()[child.pid], os.getpid())
            self.assertIn(child.pid, processes.named("sleep"))
            self.assertEqual(processes.environment(child.pid), {"TMUX_PANE": "%1", "EMPTY": ""})
            self.assertEqual(processes.words(child.pid)[1], "20")
            self.assertEqual(processes.folder(child.pid), os.getcwd())
            child.kill()
        self.assertEqual((processes.environment(child.pid), processes.folder(child.pid)), ({}, None))
