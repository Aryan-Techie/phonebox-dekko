"""The small window on the computer that asks for a name. The program that draws it is a stand-in here."""
import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

import helpers      # noqa: F401  puts src/ in the path

from dekko import window


class Words(unittest.TestCase):
    def on(self, system, programs=(), desktop=""):
        with mock.patch.object(window.sys, "platform", system), mock.patch.object(window, "_ready", lambda: None), mock.patch.dict(os.environ, {"XDG_CURRENT_DESKTOP": desktop}), \
                mock.patch.object(window.shutil, "which", lambda name: name if name in programs else None):
            return window.words("What for?", 90)

    def test_each_system_has_its_own(self):
        mac = self.on("darwin")
        self.assertEqual((mac[0], mac[-2:]), ("/usr/bin/osascript", ["What for?", "90"]), "the text is a word of its own, never a part of the script")
        windows = self.on("win32")
        self.assertEqual(windows[0], "powershell.exe")
        self.assertNotIn("-EncodedCommand", windows)
        self.assertNotIn('"', windows[-1], "the way through the command line eats them")

    def test_linux_takes_what_the_desktop_has(self):
        self.assertIsNone(self.on("linux"), "nothing there")
        self.assertEqual(self.on("linux", ["zenity"])[0], "zenity")
        self.assertEqual(self.on("linux", ["zenity", "kdialog"], "KDE")[0], "kdialog")
        self.assertEqual(self.on("linux", ["zenity", "kdialog"], "ubuntu:GNOME")[0], "zenity")
        self.assertEqual(self.on("linux", ["zenity", "omarchy-menu-input"], "Hyprland")[0], "omarchy-menu-input")


class Ask(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def ask(self, code, seconds=5, goes_on=lambda: True):
        file = self.folder / "window.py"
        file.write_text(code, encoding="utf-8")
        with mock.patch.object(window, "words", lambda *_: [sys.executable, "-X", "utf8", str(file)]):
            return window.ask("What for?", seconds, goes_on)

    def test_what_was_typed(self):
        self.assertEqual(self.ask("print('  Learn   guitar \U0001f3b8 ')"), "Learn guitar \U0001f3b8")

    def test_one_line_and_not_a_book(self):
        self.assertEqual(self.ask("print('One\\nTwo\\tThree\\x07')"), "One Two Three")
        self.assertEqual(len(self.ask("print('a' * 5000)")), window.LONGEST)
        self.assertEqual(self.ask("print('Read, then write,, a lot')"), "Read then write a lot", "a comma stands between two names in dekko settings")

    def test_escape_and_nothing_typed(self):
        self.assertEqual(self.ask("import sys; print('half a na'); sys.exit(1)"), "")
        self.assertEqual(self.ask("print()"), "")

    def test_the_phone_takes_it_back(self):
        """The window goes, and at once."""
        mark, open_ = self.folder / "still", threading.Event()
        threading.Timer(.6, open_.set).start()
        began = time.monotonic()
        self.assertEqual(self.ask(f"import time; time.sleep(3); open({str(mark)!r}, 'w').close(); print('late')", 10, lambda: not open_.is_set()), "")
        self.assertLess(time.monotonic() - began, 2.5)
        time.sleep(max(0, 3.4 - (time.monotonic() - began)))
        self.assertFalse(mark.exists(), "the program was ended")

    def test_nobody_answers(self):
        began = time.monotonic()
        self.assertEqual(self.ask("import time; time.sleep(9)", 1), "")
        self.assertLess(time.monotonic() - began, 4)

    def test_nothing_to_ask_with(self):
        with mock.patch.object(window, "words", lambda *_: None):
            self.assertEqual(window.ask("What for?", 5), "")


if __name__ == "__main__":
    unittest.main()
