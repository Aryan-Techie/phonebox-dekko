import csv
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import date, datetime
from pathlib import Path
from unittest import mock

from helpers import ROOT
from phonebox import FakePhoneBox

from dekko import stopwatch

DAY = date(2026, 12, 28)


def at(hour, minute=0, second=0, day=28):
    return int(datetime(2026, 12, day, hour, minute, second).timestamp())


T = at(14)      # when the sessions here begin
EMPTY = {}


def ran(*steps, state=EMPTY):
    """The state after these steps: (function, seconds after T, more)."""
    for step, seconds, *more in steps:
        state = step(state, *more, T + seconds) if step is stopwatch.start else step(state, T + seconds, *more)
    return state


def spans(state):
    """What is kept of the session that was just finished: (seconds after T at its start, minutes)."""
    return [(datetime.strptime(start, "%Y-%m-%d %H:%M").timestamp() - T, minutes) for start, _, minutes, _ in state["unsaved"]]


class Session(unittest.TestCase):
    """The rules, without a clock and without files."""

    def test_a_pause_does_not_count(self):
        state = ran((stopwatch.start, 0, "Write"), (stopwatch.pause, 600), (stopwatch.resume, 900), (stopwatch.finish, 1500))
        self.assertIsNone(state["session"])
        self.assertEqual(spans(state), [(0, 10), (900, 10)])
        self.assertEqual({name for *_, name in state["unsaved"]}, {"Write"})

    def test_the_time_of_a_session(self):
        state = ran((stopwatch.start, 0, ""), (stopwatch.pause, 600), (stopwatch.resume, 900))
        self.assertEqual(stopwatch.seconds(state["session"], T + 1000), 700)
        state = ran((stopwatch.pause, 1000), state=state)
        self.assertEqual(stopwatch.seconds(state["session"], T + 5000), 700)

    def test_a_second_pause_or_a_second_go_changes_nothing(self):
        paused = ran((stopwatch.start, 0, ""), (stopwatch.pause, 600))
        self.assertEqual(ran((stopwatch.pause, 700), state=paused), paused)
        goes_on = ran((stopwatch.resume, 900), state=paused)
        self.assertEqual(ran((stopwatch.resume, 950), state=goes_on), goes_on)

    def test_nothing_runs(self):
        for step in (stopwatch.pause, stopwatch.resume, stopwatch.finish, stopwatch.undo):
            self.assertIsNone(step(EMPTY, T).get("session"), step.__name__)

    def test_minutes_add_up(self):
        state = ran((stopwatch.start, 0, ""), (stopwatch.pause, 90), (stopwatch.resume, 100), (stopwatch.pause, 190), (stopwatch.resume, 200), (stopwatch.finish, 290))
        self.assertIn(sum(minutes for _, minutes in spans(state)), (4, 5), "270 s in three parts of 90 s")

    def test_over_midnight(self):
        state = stopwatch.finish(stopwatch.start(EMPTY, "Late", at(23, 50)), at(0, 20, day=29))
        self.assertEqual(state["unsaved"], [["2026-12-28 23:50", "2026-12-29 00:00", 10, "Late"], ["2026-12-29 00:00", "2026-12-29 00:20", 20, "Late"]])

    def test_under_a_minute_is_not_kept(self):
        self.assertEqual(ran((stopwatch.start, 0, ""), (stopwatch.finish, 59))["unsaved"], [])
        self.assertEqual(spans(ran((stopwatch.start, 0, ""), (stopwatch.finish, 60))), [(0, 1)])

    def test_the_clock_goes_back(self):
        state = ran((stopwatch.start, 0, ""))
        self.assertEqual(stopwatch.seconds(state["session"], T - 500), 0)
        self.assertEqual(ran((stopwatch.finish, -500), state=state)["unsaved"], [])

    def test_a_start_while_one_runs_keeps_the_first(self):
        state = ran((stopwatch.start, 0, "One"), (stopwatch.start, 600, "Two"))
        self.assertEqual((state["session"]["name"], state["session"]["since"]), ("Two", T + 600))
        self.assertEqual([(minutes, name) for *_, minutes, name in state["unsaved"]], [(10, "One")])

    def test_taking_back_the_end(self):
        before = ran((stopwatch.start, 0, "Write"), (stopwatch.pause, 600), (stopwatch.resume, 900))
        done = ran((stopwatch.finish, 1500), state=before)
        self.assertEqual((done["undo"]["name"], done["undo"]["minutes"]), ("Write", 20))
        back = ran((stopwatch.undo, 1510), state=done)
        self.assertEqual((back["session"], back["unsaved"], back["undo"]), (before["session"], [], None))
        late = ran((stopwatch.undo, 1500 + stopwatch.UNDO + 1), state=done)
        self.assertEqual((late["session"], len(late["unsaved"])), (None, 2))


class Days(unittest.TestCase):
    LINES = [["2026-12-21 10:00", "2026-12-21 11:00", 60, "Old"], ["2026-12-22 10:00", "2026-12-22 10:30", 30, "Study"], ["2026-12-28 09:00", "2026-12-28 09:20", 20, "Write"],
             ["2026-12-28 10:00", "2026-12-28 10:05", 5, ""]]

    def test_the_last_seven_days(self):
        self.assertEqual(stopwatch.week(self.LINES, None, DAY), [30, 0, 0, 0, 0, 0, 25], "today is the last one, and a day a week ago is gone")

    def test_what_a_session_had_before_its_pause_counts_too(self):
        session = ran((stopwatch.start, 0, "Write"), (stopwatch.pause, 600), (stopwatch.resume, 900))["session"]
        self.assertEqual(stopwatch.week(self.LINES, session, DAY)[-1], 35, "but not what runs now: the phone counts that itself")

    def test_where_the_time_went(self):
        session = ran((stopwatch.start, 0, "Study"), (stopwatch.pause, 600))["session"]
        self.assertEqual(stopwatch.by_name(self.LINES, session, DAY), [["Study", 40], ["Write", 20], ["", 5]])
        many = [["2026-12-28 09:00", "2026-12-28 09:20", 20 + i, f"Name {i}"] for i in range(20)]
        self.assertEqual(stopwatch.by_name(many, None, DAY)[0], ["Name 19", 39])
        self.assertEqual(len(stopwatch.by_name(many, None, DAY)), 8)


class History(unittest.TestCase):
    """The file with the times."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.file = Path(folder.name) / "new" / "stopwatch.csv"
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(stopwatch, "HISTORY", self.file).start()

    def rows(self):
        with open(self.file, encoding="utf-8-sig", newline="") as file:
            return list(csv.reader(file))

    def test_titles_stay_what_they_were(self):
        titles = ['a, "b"\nc 🎈', "=1+1", "+1", "-1", "@home", "Plain"]
        lines = [["2026-12-28 09:00", "2026-12-28 09:20", 20, title] for title in titles]
        stopwatch.save(lines)
        self.assertEqual(self.rows()[0], ["from", "to", "minutes", "name"])
        self.assertEqual([row[3] for row in self.rows()[1:]], ['a, "b" c 🎈', "'=1+1", "'+1", "'-1", "'@home", "Plain"], "no table takes a title for a formula")
        self.assertEqual([name for *_, name in stopwatch.saved()], ['a, "b" c 🎈', "=1+1", "+1", "-1", "@home", "Plain"])

    def test_only_its_owner_can_read_it(self):
        stopwatch.save([["2026-12-28 09:00", "2026-12-28 09:20", 20, "x"]])
        if os.name != "nt":
            self.assertEqual(stat.S_IMODE(self.file.stat().st_mode), 0o600)
        self.assertTrue(self.file.read_bytes().startswith(b"\xef\xbb\xbf"), "or Excel takes it for another alphabet")

    def test_a_line_that_makes_no_sense_is_left_out_and_left_alone(self):
        self.file.parent.mkdir()
        self.file.write_text("from,to,minutes,name\n2026-12-28 09:00,2026-12-28 09:20,20,Good\n28.12.2026 10:00,x,ten,Bad\n\nhello\n2026-12-28 11:00,2026-12-28 11:05,5\n", encoding="utf-8")
        stopwatch.save([["2026-12-28 12:00", "2026-12-28 12:30", 30, "New"]])
        self.assertEqual([(minutes, name) for *_, minutes, name in stopwatch.saved()], [(20, "Good"), (5, ""), (30, "New")])
        self.assertIn("28.12.2026 10:00,x,ten,Bad", self.file.read_text(encoding="utf-8"))

    def test_a_table_that_another_program_wrote(self):
        self.file.parent.mkdir()
        self.file.write_text("from;to;minutes;name\r\n2026-12-28 09:00;2026-12-28 09:20;20;Good", encoding="utf-8")      # no end after the last line
        stopwatch.save([["2026-12-28 12:00", "2026-12-28 12:30", 30, "a;b"]])
        self.assertEqual([(minutes, name) for *_, minutes, name in stopwatch.saved()], [(20, "Good"), (30, "a;b")])

    def test_taking_lines_out_again(self):
        first, last = ["2026-12-28 09:00", "2026-12-28 09:20", 20, "x"], ["2026-12-28 12:00", "2026-12-28 12:30", 30, "=y, z"]
        stopwatch.save([first, last])
        self.assertTrue(stopwatch.unsave([last]))
        self.assertEqual(stopwatch.saved(), [first])
        self.assertFalse(stopwatch.unsave([last]), "somebody changed the file: it stays as it is")
        self.assertEqual(stopwatch.saved(), [first])


class Taps(unittest.TestCase):
    """The program itself, as the phone starts it."""

    def setUp(self):
        self.box = FakePhoneBox().__enter__()
        self.addCleanup(self.box.__exit__)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        self.private = self.home / ("Dekko" if sys.platform == "win32" else ".config/dekko")
        (self.home / "lib").mkdir()
        for file, name in (("tasks.py", "dekko_tasks.py"), ("notes.py", "notes.py"), ("stopwatch.py", "dekko_stopwatch.py")):      # as the installer names them
            shutil.copy(ROOT / "src/dekko" / file, self.home / "lib" / name)
        self.env = {**os.environ, "HOME": str(self.home), "APPDATA": str(self.home), "LOCALAPPDATA": str(self.home), "DEKKO_HOME": str(self.home)}
        (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address, "stopwatch": {"enabled": True, "names": ["Writing", "Étude 🎹"]}}, ensure_ascii=False), encoding="utf-8")
        self.box.pushed["dekko-tasks"] = {"data": {"today": [{"n": 5, "text": "Send the [poster](https://example.com) to **Maya**"}], "inbox": [{"n": 6, "text": "Later"}]}, "at": 0}

    def start(self, *words):
        return subprocess.run([sys.executable, str(self.home / "lib/dekko_stopwatch.py"), *words], env=self.env, capture_output=True, text=True, timeout=20)

    def tap(self, *words):
        done = self.start(*words)
        self.assertEqual(done.returncode, 0, done.stderr)
        return self.box.pushed["dekko-stopwatch"]["data"]

    def began(self, seconds):
        """As if the session that runs had begun so long ago."""
        file = self.home / "state/stopwatch.json"
        state = json.loads(file.read_text(encoding="utf-8"))
        state["session"]["since"] -= seconds
        file.write_text(json.dumps(state), encoding="utf-8")

    def test_from_start_to_undo(self):
        self.assertEqual(self.tap("sync")["state"], "idle")
        value = self.tap("start", "0")
        self.assertEqual((value["state"], value["name"], value["before"], len(value["days"]), value["undo"]), ("running", "", 0, 7, None))
        self.assertLess(abs(value["since"] - time.time() * 1000), 20_000)
        self.assertEqual(value["day"], date.today().isoformat())
        self.began(1500)
        value = self.tap("pause")
        self.assertEqual((value["state"], value["since"], round(value["before"] / 60e3)), ("paused", 0, 25))
        self.assertEqual(self.tap("resume")["state"], "running")
        value = self.tap("finish")
        self.assertEqual((value["state"], value["name"], value["undo"]["minutes"], sum(value["days"])), ("idle", "", 25, 25))
        self.assertGreater(value["undo"]["until"], time.time() * 1000)
        self.assertEqual(len((self.private / "stopwatch.csv").read_text(encoding="utf-8").splitlines()), 2 if date.fromtimestamp(time.time() - 1500) == date.today() else 3)
        value = self.tap("undo")
        self.assertEqual((value["state"], round(value["before"] / 60e3), sum(value["days"])), ("running", 25, 25))
        self.assertEqual((self.private / "stopwatch.csv").read_text(encoding="utf-8-sig").split(), ["from,to,minutes,name"])

    def test_a_task_a_name_and_a_number_nobody_knows(self):
        self.assertEqual(self.tap("start", "5")["name"], "Send the poster to Maya")
        self.assertEqual(self.tap("start", "6")["name"], "Later")
        self.assertEqual(self.tap("start", "77")["name"], "")
        self.assertEqual(self.tap("name", "2")["name"], "Étude 🎹")
        self.assertEqual(self.tap("name", "9")["name"], "")

    def test_the_key_on_the_keyboard(self):
        self.assertEqual([self.tap("toggle")["state"] for _ in range(3)], ["running", "paused", "running"])

    def test_a_file_that_cannot_be_written(self):
        """Excel on Windows keeps a file it shows for itself. Here a folder stands in its way."""
        self.tap("start", "5")
        self.began(600)
        (self.private / "stopwatch.csv").mkdir(parents=True)
        value = self.tap("finish")
        self.assertEqual((value["state"], sum(value["days"])), ("idle", 10), "it counts, although it is not in the file yet")
        (self.private / "stopwatch.csv").rmdir()
        for _ in range(2):
            self.assertEqual(sum(self.tap("sync")["days"]), 10)
        self.assertEqual((self.private / "stopwatch.csv").read_text(encoding="utf-8").count("Send the poster"), 1 if date.fromtimestamp(time.time() - 600) == date.today() else 2)

    def test_a_state_that_is_no_use(self):
        (self.home / "state").mkdir()
        for text in ("", "{", "[]", '{"session": 5}', '{"session": {"name": "x"}}'):
            (self.home / "state/stopwatch.json").write_text(text)
            self.assertEqual(self.tap("start", "0")["state"], "running", text)

    def test_phonebox_is_not_there(self):
        """The time runs all the same, and the phone hears of it later."""
        address = self.box.address
        (self.home / "config.json").write_text(json.dumps({"phonebox": "http://127.0.0.1:9"}))
        self.assertIn("the phone was not told", self.start("start", "0").stderr)
        (self.home / "config.json").write_text(json.dumps({"phonebox": address}))
        self.assertEqual(self.tap("sync")["state"], "running")

    def test_words_it_does_not_know(self):
        for words in ([], ["start"], ["start", "x"], ["name", "0"], ["delete"], ["start", "1", "2"]):
            self.assertNotEqual(self.start(*words).returncode, 0, words)


if __name__ == "__main__":
    unittest.main()
