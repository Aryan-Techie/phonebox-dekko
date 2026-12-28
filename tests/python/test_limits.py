"""Nothing that answers slowly, without an end or not at all may hold Dekko up or fill the memory or the disk. And with no
phone connected, next to nothing is asked for."""
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

from helpers import ROOT
from phonebox import FakePhoneBox, FakeTodoist

from dekko import phonebox, tasks

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper import common, meetings  # noqa: E402

CONFIG = {"clock": "24h", "meetings": {"calendars": [], "minutesBefore": 2, "links": []}}


class Answers(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox().__enter__()
        self.addCleanup(self.box.__exit__)
        self.addCleanup(setattr, self.box, "trouble", None)

    def test_an_answer_has_to_end(self):
        for whole in (common.whole, tasks.whole):
            self.box.trouble = "drip"
            start = time.monotonic()
            with self.assertRaises(OSError), tasks.DIRECT.open(self.box.address, timeout=5) as answer:
                whole(answer, .5)
            self.assertLess(time.monotonic() - start, 3)
            self.box.trouble = "flood"
            with self.assertRaises(OSError), tasks.DIRECT.open(self.box.address, timeout=5) as answer:
                whole(answer, 20, 5_000_000)
            self.box.trouble = "cut"
            with self.assertRaises(OSError), tasks.DIRECT.open(self.box.address, timeout=5) as answer:
                whole(answer, 5)
            self.box.trouble = None
            with tasks.DIRECT.open(self.box.address + "/api/info", timeout=5) as answer:
                self.assertEqual(json.loads(whole(answer, 5)), {"version": "0.13.0"})

    def test_what_asks_phonebox_goes_on(self):
        for self.box.trouble in ("flood", "cut"):
            self.assertIsNone(common.Agent(self.box.address).json("state"))
            with self.assertRaises(phonebox.PhoneBoxError):
                phonebox.PhoneBox(self.box.address).version()


class Todoist(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        (self.home / "token").write_text("secret-token\n")
        self.box, self.todoist = FakePhoneBox().__enter__(), FakeTodoist([{"id": "in", "name": "Inbox", "inbox_project": True, "color": "grey"}], []).__enter__()
        self.addCleanup(self.box.__exit__)
        self.addCleanup(self.todoist.__exit__)
        (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address}))
        for name, value in {"HOME": self.home, "TOKEN_FILE": self.home / "token", "API": self.todoist.address, "WINDOWS": False}.items():
            patch = mock.patch.object(tasks, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def test_the_token_goes_to_todoist_only(self):
        with FakeTodoist([], []) as other:
            self.todoist.answer = lambda *_: (302, b"", {"Location": other.address + "/projects"})
            self.assertEqual(tasks.ask("/projects")["results"], [])
            self.assertEqual((len(other.asked), other.tokens), (1, {None}))

    def test_a_list_that_points_to_itself(self):
        self.todoist.answer = lambda *_: (200, {"results": [{"id": "a"}], "next_cursor": "again"}, {})
        self.assertEqual(len(tasks.ask_all("/tasks")), 50)

    def test_nothing_is_asked_while_no_phone_is_there(self):
        now, rounds = [time.time()], []

        def sleep(seconds):
            now[0] += seconds
            rounds.append(len(self.todoist.asked))
            if len(rounds) == 24:      # two minutes
                self.assertEqual(rounds[-1], 0)
                self.assertNotIn("dekko-tasks", self.box.pushed)
                self.assertLessEqual(len(self.box.asked), 24, "PhoneBox is asked too often")
                self.box.phones = [{"id": "p", "lastSeen": now[0] * 1000 + 1e9}]
            if len(rounds) == 27:
                raise KeyboardInterrupt
        with mock.patch.object(tasks.time, "sleep", sleep), mock.patch.object(tasks.time, "time", lambda: now[0]), self.assertRaises(KeyboardInterrupt):
            tasks.watch()
        self.assertGreater(rounds[-1], 0, "the phone came back and got no tasks")
        self.assertIn("dekko-tasks", self.box.pushed)


class Files(unittest.TestCase):
    def test_a_command_that_talks_for_weeks_does_not_fill_the_disk(self):
        with tempfile.TemporaryDirectory() as folder:
            place = Path(folder, "log")
            with open(place, "w", encoding="utf-8") as log:
                common.keep_small(log, 20_000, .02)
                talks = "import sys, time\nfor i in range(400): print('x' * 500, i, flush=True); time.sleep(.002)\nprint('the end')"
                subprocess.run([sys.executable, "-c", talks], stdout=log, stderr=log, check=True)
            text = place.read_bytes()
            self.assertLess(len(text), 150_000)
            self.assertTrue(text.rstrip().endswith(b"the end"))
            self.assertNotIn(b"\0", text)

    def test_the_end_of_a_long_log_stays(self):      # it says why a command failed
        with tempfile.TemporaryDirectory() as folder:
            place = Path(folder, "log")
            with open(place, "w", encoding="utf-8") as log:
                os.write(log.fileno(), b"".join(b"line %d %s\n" % (n, b"x" * 90) for n in range(400)) + b"the end\n")
                common.keep_small(log, 20_000, .01)
                until = time.monotonic() + 5
                while place.stat().st_size > 20_000 and time.monotonic() < until:
                    time.sleep(.01)
                time.sleep(.05)
                os.write(log.fileno(), b"and on\n")
                text = place.read_bytes()
        self.assertLess(len(text), 20_000)
        self.assertGreater(len(text), 2_000)
        self.assertTrue(text.startswith(b"line "), "it begins in the middle of a line")
        self.assertTrue(text.endswith(b"x\nthe end\nand on\n"), text[-60:])


class Calendars(unittest.TestCase):
    def test_a_broken_calendar_is_read_quickly(self):
        start = time.monotonic()
        self.assertEqual(meetings.calls_in_feed("BEGIN:VEVENT\nSUMMARY:x\n" * 100_000, meetings.SERVICES), {})
        self.assertLess(time.monotonic() - start, 3)

    def test_calls_of_a_calendar_that_was_taken_out_are_forgotten(self):
        settings = {"calendars": [{"url": "https://a.example/a.ics"}, {"url": "https://b.example/b.ics"}]}
        reader = meetings.Meetings(CONFIG, mock.Mock(json=lambda path: settings))

        def answer(address, timeout):
            if slow:
                raise OSError
            name = address[8]
            text = f"BEGIN:VEVENT\nSUMMARY:{name}\nLOCATION:https://zoom.us/j/{name}\nEND:VEVENT\n".encode()
            found = mock.MagicMock(length=0, read1=mock.Mock(side_effect=[text, b""]))
            found.__enter__.return_value = found
            return found
        slow = False
        with mock.patch.object(meetings, "fetch", answer):
            reader._fetch()
            self.assertEqual({title for calls in reader.feeds.values() for title in calls}, {"a", "b"})
            slow = True      # what is known stays, as long as the calendar is there
            settings["calendars"].pop()
            reader._fetch()
            self.assertEqual({title for calls in reader.feeds.values() for title in calls}, {"a"})


class Taps(unittest.TestCase):
    def test_a_tap_does_not_wait_for_what_it_does_not_use(self):
        if sys.platform == "darwin":
            self.skipTest("a Mac's helper is not Python")
        words = "import sys; sys.path.insert(0, sys.argv[1]); from dekko_helper import common, main, part; part('programs'), part('commands'); print(*sys.modules)"
        loaded = subprocess.run([sys.executable, "-ISc", words, str(ROOT / "helper")], capture_output=True, text=True, check=True).stdout.split()
        self.assertEqual([name for name in ("urllib.request", "urllib.parse", "http.client", "ssl", "email") if name in loaded], [])


if __name__ == "__main__":
    unittest.main()
