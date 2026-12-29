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
            return window.programs("What for?", 90)

    def test_each_system_has_its_own(self):
        mac, = self.on("darwin")
        self.assertEqual((mac[0], mac[-2:]), ("/usr/bin/osascript", ["What for?", "90"]), "the text is a word of its own, never a part of the script")
        windows, = self.on("win32")
        self.assertEqual(windows[0], "powershell.exe")
        self.assertNotIn("-EncodedCommand", windows)
        self.assertNotIn('"', windows[-1], "the way through the command line eats them")

    def test_linux_takes_what_the_desktop_has(self):
        names = lambda *there: [one[0] for one in self.on("linux", *there)]
        self.assertEqual(names(), [], "nothing there")
        self.assertEqual(names(["zenity"]), ["zenity"])
        self.assertEqual(names(["zenity", "kdialog"], "KDE"), ["kdialog", "zenity"])
        self.assertEqual(names(["zenity", "kdialog"], "ubuntu:GNOME"), ["zenity", "kdialog"])
        self.assertEqual(names(["zenity", "omarchy-menu-input"], "Hyprland"), ["omarchy-menu-input", "zenity"])


class Ask(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def ask(self, *codes, seconds=5, goes_on=lambda: True):
        """`codes`: what each program there does. Some time passes before anybody presses a key."""
        programs = []
        for i, code in enumerate(codes):
            file = self.folder / f"window{i}.py"
            file.write_text(code, encoding="utf-8")
            programs.append([sys.executable, "-X", "utf8", str(file)])
        with mock.patch.object(window, "programs", lambda *_: programs):
            return window.ask("What for?", seconds, goes_on)

    def test_what_was_typed(self):
        self.assertEqual(self.ask("print('  Learn   guitar \U0001f3b8 ')"), "Learn guitar \U0001f3b8")

    def test_one_line_and_not_a_book(self):
        self.assertEqual(self.ask("print('One\\nTwo\\tThree\\x07')"), "One Two Three")
        self.assertEqual(len(self.ask("print('a' * 5000)")), window.LONGEST)
        self.assertEqual(self.ask("print('Read, then write,, a lot')"), "Read then write a lot", "a comma stands between two names in dekko settings")

    def test_escape_and_nothing_typed(self):
        self.assertEqual(self.ask(f"import sys, time; time.sleep({window.AT_ONCE}); print('half a na'); sys.exit(1)"), "")
        self.assertEqual(self.ask("print()"), "")

    def test_the_phone_takes_it_back(self):
        """The window goes, and at once."""
        mark, open_ = self.folder / "still", threading.Event()
        threading.Timer(.6, open_.set).start()
        began = time.monotonic()
        self.assertEqual(self.ask(f"import time; time.sleep(3); open({str(mark)!r}, 'w').close(); print('late')", seconds=10, goes_on=lambda: not open_.is_set()), "")
        self.assertLess(time.monotonic() - began, 2.5)
        time.sleep(max(0, 3.4 - (time.monotonic() - began)))
        self.assertFalse(mark.exists(), "the program was ended")

    def test_nobody_answers(self):
        began = time.monotonic()
        self.assertEqual(self.ask("import time; time.sleep(9)", seconds=1), "")
        self.assertLess(time.monotonic() - began, 4)

    def test_a_program_that_cannot_draw_here(self):
        """It is installed, and ends at once: nobody is that quick with Escape."""
        broken = "import sys; print('no display', file=sys.stderr); sys.exit(1)"
        self.assertEqual(self.ask(broken, "print('Learn guitar')"), "Learn guitar", "the next one asks")
        self.assertIsNone(self.ask(broken, broken), "none of them can")
        self.assertIsNone(self.ask(), "there is none")


if __name__ == "__main__":
    unittest.main()
