import contextlib
import csv
import io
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


def stopwatch_steps(state, *steps):
    """Like `ran`, with more to say to a step: (what, when, ...)."""
    for what, when, *more in steps:
        state = what(state, T + when, *more)
    return state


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


class Timer(unittest.TestCase):
    """A session with a length. 25 minutes, begun at T, unless a test says something else."""

    def timer(self, *steps, minutes=25, name="Write"):
        return ran((stopwatch.choose, 0, minutes), (stopwatch.start, 0, name), *steps)

    def left(self, state, seconds):
        return state["session"]["length"] - stopwatch.seconds(state["session"], T + seconds)

    def test_it_counts_down_what_was_worked(self):
        state = self.timer((stopwatch.pause, 600), (stopwatch.resume, 1200))
        self.assertEqual(self.left(state, 1300), 25 * 60 - 700)
        self.assertEqual(stopwatch.due(state), T + 1200 + 900, "the pause comes on top")
        self.assertIsNone(stopwatch.due(self.timer((stopwatch.pause, 600))), "while it stands nothing is due")
        self.assertIsNone(stopwatch.due(ran((stopwatch.start, 0, ""))), "a stopwatch never is")

    def test_at_zero_it_stops_and_nothing_after_it_counts(self):
        self.assertEqual(stopwatch.ring(self.timer(), T + 1499), self.timer())
        for late in (1500, 1507, 4000):
            state = stopwatch.ring(self.timer(), T + late)
            self.assertEqual((state["session"]["since"], state["session"]["held"], state["session"]["stretches"]), (None, "time", [[T, T + 1500]]))
            self.assertEqual(spans(stopwatch.finish(state, T + late + 60)), [(0, 25)])
        self.assertEqual(spans(ran((stopwatch.finish, 5000), state=self.timer())), [(0, 25)], "also when nobody looked in between")
        self.assertEqual(ran((stopwatch.pause, 5000), state=self.timer())["session"]["held"], "time")

    def test_going_on_makes_a_stopwatch_of_it(self):
        state = ran((stopwatch.ring, 1500), (stopwatch.resume, 1800), state=self.timer())
        self.assertEqual((state["session"]["length"], state["session"]["since"], stopwatch.due(state)), (0, T + 1800, None))
        self.assertEqual(spans(ran((stopwatch.finish, 2400), state=state)), [(0, 25), (1800, 10)], "the five minutes between are nobody's")

    def test_five_more(self):
        self.assertEqual(stopwatch.due(self.timer((stopwatch.more, 100), (stopwatch.more, 101))), T + 35 * 60)
        state = ran((stopwatch.ring, 1500), (stopwatch.more, 1800), state=self.timer())
        self.assertEqual((state["session"]["held"], stopwatch.due(state)), (None, T + 1800 + 300))
        paused = self.timer((stopwatch.pause, 600), (stopwatch.more, 700))
        self.assertEqual((paused["session"]["since"], self.left(paused, 700)), (None, 1200), "a pause stays one")
        plain = ran((stopwatch.start, 0, ""))
        self.assertEqual(stopwatch.more(plain, T + 60), plain)
        self.assertEqual(stopwatch.more(EMPTY, T).get("session"), None)

    def test_again(self):
        state = ran((stopwatch.more, 10), (stopwatch.ring, 1800), (stopwatch.again, 1900), state=self.timer())
        self.assertEqual((state["session"]["name"], state["session"]["since"], stopwatch.due(state)), ("Write", T + 1900, T + 1900 + 1500), "as long as it was meant to be, without the five minutes more")
        self.assertEqual(spans(state), [(0, 30)])
        self.assertEqual(stopwatch.again(EMPTY, T).get("session"), None)

    def test_a_break_is_written_nowhere(self):
        state = ran((stopwatch.ring, 1500), (stopwatch.rest, 1510), state=self.timer())
        self.assertEqual((state["session"], state["rest"], spans(state)), (None, T + 1510 + stopwatch.REST, [(0, 25)]))
        self.assertEqual(stopwatch.ring(state, T + 1510 + stopwatch.REST - 1), state)
        self.assertIsNone(stopwatch.ring(state, T + 1510 + stopwatch.REST)["rest"])
        self.assertIsNone(ran((stopwatch.start, 1600, ""), state=state)["rest"], "whoever starts has rested")

    def test_what_is_chosen_stays(self):
        state = self.timer((stopwatch.finish, 1200), (stopwatch.start, 1300, "Next"))
        self.assertEqual((state["choice"], state["session"]["length"]), (25, 1500))
        state = ran((stopwatch.choose, 1310, 0), state=state)
        self.assertEqual((state["choice"], state["session"]["length"]), (0, 1500), "what runs stays what it is")
        self.assertEqual(state["timed"], 25, "and the last length is there for the next timer")
        self.assertEqual(ran((stopwatch.start, 1400, ""), state=state)["session"]["length"], 0)

    def test_taking_back_the_end(self):
        back = ran((stopwatch.finish, 600), (stopwatch.undo, 610), state=self.timer())
        self.assertEqual(stopwatch.due(back), T + 1500)

    def test_a_session_of_an_older_dekko(self):
        old = {"session": {"name": "Write", "stretches": [], "since": T, "held": None}, "undo": None, "unsaved": [], "seen": None, "awake": None, "left": None, "anyway": False}
        self.assertEqual(spans(stopwatch.finish(stopwatch.ring(old, T + 600), T + 600)), [(0, 10)])


class Named(unittest.TestCase):
    """A tap starts at once. What it is for can be said before, while it runs, or once it is over."""

    def timer(self, *steps, name="", number=0):
        return stopwatch_steps(stopwatch.start(EMPTY, name, T, 25, number), *steps)

    def test_a_tap_says_how_long(self):
        state = self.timer(name="Write")
        self.assertEqual((state["session"]["length"], state["session"]["asked"], state["choice"], state["timed"]), (1500, 1500, 25, 25))
        state = stopwatch.start(state, "Study", T + 60, 0)
        self.assertEqual((state["session"]["length"], state["choice"], state["timed"]), (0, 0, 25), "0 is a stopwatch, and the last length stays")
        self.assertEqual(stopwatch.start(state, "", T + 120)["session"]["length"], 0, "a key on the computer begins what is chosen")

    def test_each_name_has_the_length_it_had_last(self):
        state = self.timer(name="Write")
        for at_, name, length in ((60, "Study", 60), (120, "Write", 45), (180, "", 15), (240, "Study", 0)):
            state = stopwatch.start(state, name, T + at_, length)
        self.assertEqual(state["times"], [["Study", 60], ["Write", 45]], "the newest first; without a name there is none, and a stopwatch leaves the length")
        for i in range(stopwatch.TIMES + 10):
            state = stopwatch.start(state, f"Name {i}", T + 300 + i, 25)
        self.assertEqual((len(state["times"]), state["times"][0]), (stopwatch.TIMES, [f"Name {stopwatch.TIMES + 9}", 25]))

    def test_a_name_while_it_runs_is_for_all_of_it(self):
        state = self.timer((stopwatch.pause, 600), (stopwatch.resume, 900), (stopwatch.call, 1000, "Write", 7))
        self.assertEqual((state["session"]["name"], state["session"]["task"], state["session"]["since"], state["times"]), ("Write", 7, T + 900, [["Write", 25]]))
        self.assertEqual({name for *_, name in stopwatch.finish(state, T + 1200)["unsaved"]}, {"Write"})
        corrected = stopwatch.call(state, T + 1010, "Study")
        self.assertEqual((corrected["session"]["name"], corrected["session"]["task"]), ("Study", 0))
        self.assertEqual(stopwatch.call(corrected, T + 1020, "")["session"]["name"], "")

    def test_a_name_at_zero(self):
        state = self.timer((stopwatch.ring, 1500), (stopwatch.call, 1600, "Write"), (stopwatch.finish, 1700))
        self.assertEqual([line[2:] for line in state["unsaved"]], [[25, "Write"]])

    def test_a_name_after_the_end(self):
        """Its lines have to be in `unsaved`, as for `undo`."""
        done = self.timer((stopwatch.pause, 600), (stopwatch.resume, 900), (stopwatch.finish, 1500))
        state = stopwatch.call({**done, "unsaved": [["2026-12-28 08:00", "2026-12-28 08:30", 30, "Before"], *done["unsaved"]]}, T + 1520, "Write", 7)
        self.assertEqual([line[3] for line in state["unsaved"]], ["Before", "Write", "Write"])
        self.assertEqual((state["undo"]["name"], state["undo"]["lines"], state["undo"]["session"]["task"]), ("Write", state["unsaved"][1:], 7))
        self.assertEqual(stopwatch.undo(state, T + 1530)["session"]["name"], "Write", "and taking the end back keeps it")
        self.assertEqual(stopwatch.call(done, T + 1500 + stopwatch.UNDO + 1, "Write"), done, "later it is too late")
        self.assertEqual(stopwatch.call(EMPTY, T, "Write"), EMPTY)

    def test_again_is_for_the_same_task(self):
        state = self.timer((stopwatch.ring, 1500), (stopwatch.again, 1600), name="Write", number=7)
        self.assertEqual((state["session"]["name"], state["session"]["task"], state["session"]["length"]), ("Write", 7, 1500))


class Away(unittest.TestCase):
    """What happens when nobody taps: `look` comes every ten seconds."""

    def after(self, state, *spells):
        """The state after spells of (until how many seconds after T, locked, untouched for how long at its end or None)."""
        now = state.get("seen") or T
        for end, locked, idle in spells:
            while now < T + end:
                now = min(now + stopwatch.ROUND, T + end)
                state = stopwatch.asleep(state, now, now - T)
                state = stopwatch.look(state, now, locked, 0 if idle is None else max(0, idle - (T + end - now)))
        return state

    def slept(self, state, begin, end, locked=False):
        """The computer is awake until `begin`, and again from `end` on."""
        state = self.after(state, (begin, False, None))
        return stopwatch.look(stopwatch.asleep(state, T + end, begin + 3), T + end, locked, 0)

    def test_a_timer_nobody_answers(self):
        begun = ran((stopwatch.choose, 0, 25), (stopwatch.start, 0, "Write"))
        state = self.after(begun, (1500 + stopwatch.BACK - 60, False, None))
        self.assertEqual(state["session"]["held"], "time")
        state = self.after(state, (1500 + stopwatch.BACK + 20, False, None))
        self.assertEqual((state["session"], state["undo"], spans(state)), (None, None, [(0, 25)]))

    def test_a_timer_and_the_lock(self):
        begun = ran((stopwatch.choose, 0, 25), (stopwatch.start, 0, "Write"))
        state = self.after(begun, (600, False, None), (900, True, None), (920, False, None))
        self.assertAlmostEqual(stopwatch.due(state), T + 1500 + 300, delta=2 * stopwatch.ROUND, msg="locked, it stands")
        over = self.after(begun, (1510, False, None), (1700, True, None), (1720, False, None))
        self.assertEqual(over["session"]["held"], "time", "the lock does not set it going again")

    def test_a_timer_and_sleep(self):
        begun = ran((stopwatch.choose, 0, 25), (stopwatch.start, 0, "Write"))
        self.assertEqual(self.slept(begun, 1499, 1700)["session"]["held"], "time", "it was over just before")
        state = self.slept(begun, 600, 1700)
        self.assertEqual(stopwatch.due(state), T + 1700 + 1500 - 603, "asleep, it stands")

    def test_locked_and_back(self):
        state = self.after(ran((stopwatch.start, 0, "Write")), (600, False, None), (1200, True, None))
        self.assertEqual((state["session"]["since"], state["session"]["held"]), (None, "away"))
        self.assertAlmostEqual(stopwatch.seconds(state["session"], T + 1200), 600, delta=stopwatch.ROUND)
        state = self.after(state, (1210, False, None))
        self.assertEqual((state["session"]["since"], state["session"]["held"]), (T + 1210, None), "it goes on by itself")

    def test_locked_for_long(self):
        state = self.after(ran((stopwatch.start, 0, "Write")), (600, False, None), (600 + stopwatch.BACK + 60, True, None))
        self.assertIsNone(state["session"], "it ended when the computer was locked")
        self.assertEqual(spans(state), [(0, 10)])
        self.assertIsNone(state["undo"], "nobody pressed anything that could be taken back")

    def test_asleep(self):
        state = self.slept(ran((stopwatch.start, 0, "Write")), 600, 1500)
        self.assertEqual((state["session"]["stretches"], state["session"]["since"]), ([[T, T + 603]], T + 1500), "the three seconds it was awake count")
        state = self.slept(ran((stopwatch.start, 0, "Write")), 600, 600 + stopwatch.BACK + 60)
        self.assertEqual((state["session"], spans(state)), (None, [(0, 10)]))

    def test_asleep_and_then_locked(self):
        state = self.slept(ran((stopwatch.start, 0, "Write")), 600, 1500, locked=True)
        self.assertEqual((state["session"]["stretches"], state["session"]["held"]), ([[T, T + 603]], "away"))
        state = stopwatch.look(stopwatch.asleep(state, T + 1600, 703), T + 1600, False, 0)
        self.assertEqual(state["session"]["since"], T + 1600)

    def test_asleep_while_it_was_locked(self):
        state = self.after(ran((stopwatch.start, 0, "Write")), (600, False, None), (610, True, None))
        state = stopwatch.look(stopwatch.asleep(state, T + 610 + stopwatch.BACK - 60, 615), T + 610 + stopwatch.BACK - 60, True, 0)
        state = stopwatch.look(stopwatch.asleep(state, T + 610 + stopwatch.BACK + 60, 735), T + 610 + stopwatch.BACK + 60, False, 0)
        self.assertIsNone(state["session"], "the half hour began when it was locked, not when it fell asleep")

    def test_switched_off(self):
        """The clock of a computer that was started again begins at nothing."""
        state = self.after(ran((stopwatch.start, 0, "Write")), (600, False, None))
        state = stopwatch.look(stopwatch.asleep(state, T + 1500, 20), T + 1500, False, 0)
        self.assertEqual((state["session"]["stretches"], state["session"]["since"]), ([[T, T + 600]], T + 1500))

    def test_nobody_looked_but_the_computer_was_awake(self):
        """An update of Dekko, or a service that did not run: nothing is lost."""
        state = self.after(ran((stopwatch.start, 0, "Write")), (600, False, None))
        state = stopwatch.look(stopwatch.asleep(state, T + 5000, 5000), T + 5000, False, 0)
        self.assertEqual((state["session"]["stretches"], state["session"]["since"]), ([], T))

    def test_what_slept_before_it_began(self):
        state = stopwatch.asleep({"seen": T, "awake": 0}, T + 5000, 50)
        state = self.after(stopwatch.start(state, "Write", T + 5000), (5010, False, None))
        self.assertEqual((state["session"]["stretches"], state["session"]["since"]), ([], T + 5000))

    def test_paused_by_a_finger_stays_paused(self):
        paused = ran((stopwatch.start, 0, "Write"), (stopwatch.pause, 300))
        state = self.after(paused, (600, False, None), (900, True, None), (1000, False, None))
        self.assertEqual((state["session"]["since"], state["session"]["held"]), (None, "finger"))
        state = self.after(paused, (600, False, None), (600 + stopwatch.BACK + 60, True, None))
        self.assertEqual((state["session"], spans(state)), (None, [(0, 5)]), "nobody comes back to it")
        state = self.slept(paused, 600, 600 + stopwatch.BACK + 60)
        self.assertEqual((state["session"], spans(state)), (None, [(0, 5)]))

    def test_going_on_although_the_computer_is_locked(self):
        """Somebody locks it, reads on paper, and says so on the phone."""
        away = self.after(ran((stopwatch.start, 0, "Read")), (600, False, None), (700, True, None))
        state = self.after(stopwatch.resume(away, T + 700), (2700, True, None))
        self.assertEqual(state["session"]["since"], T + 700)
        state = self.after(state, (2800, False, None), (2900, True, None))
        self.assertEqual(state["session"]["held"], "away", "the next lock pauses it again")

    def test_forgotten(self):
        """A computer that never locks and never sleeps, and somebody who went home."""
        began, left = ran((stopwatch.start, 0, "Write")), stopwatch.FORGOTTEN
        state = self.after(began, (600, False, None), (600 + left - 60, False, left - 60))
        self.assertEqual(state["session"]["since"], T, "reading on paper is work too")
        state = self.after(began, (600, False, None), (600 + left + 60, False, left + 60))
        self.assertIsNone(state["session"])
        self.assertEqual([begin for begin, _ in spans(state)], [0])
        self.assertAlmostEqual(spans(state)[0][1], 10, delta=1)

    def test_a_touch_of_the_phone_is_one_too(self):
        """Somebody reads on paper for hours, and pauses and goes on at the phone."""
        state = ran((stopwatch.start, 0, ""), (stopwatch.pause, 9000), (stopwatch.resume, 9100))
        for later in (9110, 9100 + stopwatch.FORGOTTEN - 10):
            state = stopwatch.look(state, T + later, False, later)
            self.assertEqual(state["session"]["since"], T + 9100)

    def test_nothing_to_look_after(self):
        self.assertIsNone(stopwatch.look(EMPTY, T, True, 9e9)["session"])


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


def line(day, begin, end, name="", month=12):
    """A line of the file, on a day of 2026."""
    minutes = lambda text: int(text[:2]) * 60 + int(text[3:])
    return [f"2026-{month:02d}-{day:02d} {begin}", f"2026-{month:02d}-{day:02d} {end}", minutes(end) - minutes(begin), name]


class Numbers(unittest.TestCase):
    """What the page draws beyond the seven bars. Today is Monday, 28 December."""

    def of(self, *lines, goal=0, session=None):
        return stopwatch.numbers(list(lines), session, DAY, goal)

    def test_each_day_in_the_parts_it_went_to(self):
        lines = [line(28, "09:00", "10:00", "Write"), line(28, "11:00", "11:30", "Study"), line(28, "12:00", "12:30", "Write"), line(27, "09:00", "09:20", "Study")]
        self.assertEqual(stopwatch.by_name(lines, None, DAY), [["Write", 90], ["Study", 50]])
        said = self.of(*lines)
        self.assertEqual((said["parts"][6], said["parts"][5], said["parts"][0]), ([[0, 90], [1, 30]], [[1, 20]], []))
        self.assertEqual(said["sessions"][6], [[540, 600, 0], [660, 690, 1], [720, 750, 0]])

    def test_more_names_than_there_are_colours(self):
        lines = [line(28, f"{hour:02d}:00", f"{hour:02d}:{50 - hour}", f"Name {hour}") for hour in range(12)]
        said = self.of(*lines)
        self.assertEqual(len(said["parts"][6]), stopwatch.NAMES + 1)
        self.assertEqual(said["parts"][6][-1], [stopwatch.NAMES, sum(50 - hour for hour in range(stopwatch.NAMES, 12))], "the others together")

    def test_the_seven_days_before(self):
        self.assertEqual(self.of(line(21, "09:00", "10:00"), line(15, "09:00", "09:30"), line(14, "09:00", "12:00"), line(22, "09:00", "12:00"))["last"], 90)

    def test_twelve_weeks(self):
        said = self.of(line(28, "09:00", "10:00"), line(6, "09:00", "09:30", month=10), line(5, "09:00", "12:00", month=10))
        self.assertEqual((len(said["weeks"]), said["weeks"][83], said["weeks"][0], sum(said["weeks"])), (84, 60, 30, 90), "and not a day more")

    def test_a_fact_needs_two_weeks(self):
        some = [line(day, "09:00", "11:00", "Write") for day in range(15, 28)]
        self.assertIsNone(self.of(*some)["facts"])
        self.assertIsNotNone(self.of(*some, line(28, "09:00", "11:00"))["facts"])

    def test_the_facts(self):
        lines = [line(day, "09:00", "11:00", "Write") for day in range(1, 15)] + [line(16, "14:00", "17:10"), line(17, "09:00", "09:30"), line(18, "10:00", "12:00")]
        self.assertEqual(self.of(*lines)["facts"], {"streak": 14, "longest": 190, "hours": [9, 12]}, "without a goal every day counts that has something")
        self.assertEqual(self.of(*lines, goal=150)["facts"]["streak"], 1)

    def test_a_year(self):
        lines = [line(28, "09:00", "10:00"), line(5, "14:00", "15:30", month=10), line(2, "09:00", "12:00", month=1), ["2025-12-23 09:00", "2025-12-23 09:20", 20, ""], ["2025-12-22 09:00", "2025-12-22 12:00", 180, ""]]
        said = self.of(*lines)
        self.assertEqual((len(said["year"]), said["year"][-1], sum(said["year"])), (371, 60, 60 + 90 + 180 + 20), "53 weeks, and not a day more")
        self.assertEqual(said["year"][-84:], said["weeks"])

    def test_the_facts_of_a_year(self):
        """Longer ago than twelve weeks: only the year knows it."""
        lines = [line(day, "14:00", "16:30") for day in range(1, 11)] + [line(day, "09:00", "12:20", month=3) for day in range(1, 21)]
        said = self.of(*lines)
        self.assertIsNone(said["facts"], "ten days are too few")
        self.assertEqual(said["yearFacts"], {"streak": 20, "longest": 200, "hours": [9, 12]})

    def test_a_stretch_over_midnight_is_one(self):
        lines = [line(day, "09:00", "09:10") for day in range(1, 15)] + [["2026-12-20 22:00", "2026-12-21 00:00", 120, "Late"], ["2026-12-21 00:00", "2026-12-21 01:30", 90, "Late"]]
        self.assertEqual(self.of(*lines)["facts"]["longest"], 210)

    def test_the_session_that_is_open_is_in_it(self):
        session = ran((stopwatch.start, 0, "Write"), (stopwatch.pause, 1800))["session"]
        self.assertEqual(self.of(session=session)["sessions"][6], [[840, 870, 0]])

    def test_a_long_history_is_quick_and_small(self):
        lines = [line(day, f"{hour:02d}:00", f"{hour:02d}:55", f"A name of some length, number {hour}") for day in range(1, 29) for hour in range(24)] * 3
        began = time.monotonic()
        said = self.of(*lines)
        self.assertLess(time.monotonic() - began, 1)
        self.assertLess(len(json.dumps(said)), 20_000)
        year = [[f"2026-{month:02d}-{day:02d} {hour:02d}:00", f"2026-{month:02d}-{day:02d} {hour:02d}:55", 55, f"Name {hour}"] for month in range(1, 13) for day in range(1, 29) for hour in range(24)]
        began = time.monotonic()
        self.assertLess(len(json.dumps(self.of(*year))), 20_000)
        self.assertLess(time.monotonic() - began, 1.5)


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


class Service(unittest.TestCase):
    """What runs all the time, with a clock of our own."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(mock.patch.stopall)
        home, self.now, self.locked, self.idle, self.sent, self.logged, self.fails = Path(folder.name), T, False, 0, [], [], None
        (home / "state").mkdir()
        for place, name, value in ((stopwatch, "STATE", home / "state/stopwatch.json"), (stopwatch, "HISTORY", home / "stopwatch.csv"), (stopwatch.tasks, "HOME", home),
                                   (stopwatch, "is_locked", lambda: self.locked), (stopwatch, "is_dark", lambda: False), (stopwatch, "awake", lambda: self.now - T),
                                   (stopwatch, "untouched", lambda: self.idle), (stopwatch.tasks, "push", self.push), (stopwatch.tasks, "log", self.logged.append),
                                   (stopwatch.time, "time", lambda: self.now + .4)):
            mock.patch.object(place, name, value).start()
        self.known = None, 0, None, ""

    def push(self, value, key):
        self.assertEqual(key, "stopwatch")
        if self.fails:
            raise self.fails
        self.sent.append(value)

    def rounds(self, seconds):
        """The values the phone got in this time."""
        del self.sent[:]
        end = self.now + seconds
        while self.now < end:
            self.now += stopwatch.ROUND
            self.known = stopwatch.one_round(self.known)
        return list(self.sent)

    def test_quiet_as_long_as_nothing_changes(self):
        self.assertEqual([value["state"] for value in self.rounds(20)], ["idle"])
        self.assertEqual(self.rounds(stopwatch.AGAIN - 20), [])
        self.assertEqual(len(self.rounds(20)), 1, "and once more now and then, in case it got lost")

    def test_locked_and_back(self):
        stopwatch.act("start")
        self.rounds(600)
        self.locked = True
        value = self.rounds(100)[-1]
        self.assertEqual((value["state"], value["since"], round(value["before"] / 60e3)), ("away", 0, 10))
        self.locked = False
        value = self.rounds(100)[-1]
        self.assertEqual((value["state"], round(value["before"] / 60e3)), ("running", 10))

    def test_midnight_while_nothing_runs(self):
        self.now = at(23, 59, 30)
        first, second = self.rounds(60)
        self.assertEqual((first["day"], second["day"]), ("2026-12-28", "2026-12-29"))

    def test_only_a_hint_that_nobody_is_there(self):
        """Linux does not say for how long."""
        stopwatch.act("start")
        self.idle = stopwatch.tasks.IDLE
        self.rounds(stopwatch.FORGOTTEN - 600)
        self.assertIsNotNone(stopwatch.read_state()["session"])
        self.rounds(700)
        self.assertIsNone(stopwatch.read_state()["session"])

    def test_trouble_is_said_once(self):
        self.fails = OSError("nobody answers")
        self.rounds(3 * stopwatch.AGAIN)
        self.assertEqual(len(self.logged), 1, self.logged)
        self.fails = None
        self.assertTrue(self.rounds(stopwatch.AGAIN + 20))

    def test_phonebox_was_away(self):
        """It may have been started anew, and then it knows nothing any more."""
        stopwatch.act("start")
        self.rounds(stopwatch.SOON)
        self.assertEqual(len(self.rounds(stopwatch.SOON + stopwatch.ROUND)), 1, "while it runs the phone hears it every minute")
        stopwatch.act("finish")
        self.rounds(20)
        self.fails = OSError("nobody answers")
        self.rounds(3 * stopwatch.AGAIN)
        self.fails = None
        self.assertEqual(len(self.rounds(stopwatch.SOON + stopwatch.ROUND)), 1, "and soon after it is back")

    def test_the_key_right_after_unlocking(self):
        """The phone still says that it stands. So the key goes on, as the next look would."""
        stopwatch.act("start")
        self.rounds(600)
        self.locked = True
        self.rounds(60)
        self.locked = False
        self.now += 3
        with contextlib.redirect_stdout(io.StringIO()) as said:
            stopwatch.act("toggle")
            self.assertTrue(stopwatch.read_state()["session"]["since"])
            stopwatch.act("toggle")
        self.assertIsNone(stopwatch.read_state()["session"]["since"])
        self.assertEqual(said.getvalue(), "The stopwatch runs\nThe stopwatch is paused\n")

    def test_asks_the_desktop_only_while_something_runs(self):
        link = mock.Mock()
        stopwatch.act("start")
        with mock.patch.dict(stopwatch._desktop, {"link": link}):
            self.rounds(20)
            link.close.assert_not_called()
            stopwatch.act("finish")
            self.rounds(20)
            link.close.assert_called_once_with()

    def test_started_although_the_computer_is_locked(self):
        self.locked = True
        stopwatch.act("start")
        self.assertEqual(self.rounds(100)[-1]["state"], "running", "somebody said so on the phone")
        self.locked = False
        self.rounds(20)
        self.locked = True
        self.assertEqual(self.rounds(20)[-1]["state"], "away", "the next time it is locked counts again")

    def test_a_tap_faster_than_the_next_look(self):
        """The computer just woke up, and nobody has looked yet: the night does not count."""
        stopwatch.act("start")
        self.rounds(600)
        with mock.patch.object(stopwatch, "awake", lambda: 605):
            self.now += 30_000
            stopwatch.act("pause")
        self.assertIsNone(stopwatch.read_state()["session"])
        self.assertEqual([minutes for _, _, minutes, _ in stopwatch.saved()], [10])

    def played(self):
        """What the computer played, from now on."""
        played = []
        mock.patch.object(stopwatch, "play", lambda: played.append(self.now)).start()
        (stopwatch.tasks.HOME / "config.json").write_text(json.dumps({"stopwatch": {"enabled": True}}))
        return played

    def test_a_timer_from_its_start_to_zero(self):
        played = self.played()
        stopwatch.act("length", 25)
        stopwatch.act("start")
        self.assertEqual({key: self.sent[-1][key] for key in ("state", "length", "choice", "since")}, {"state": "running", "length": 1500_000, "choice": 25, "since": T * 1000})
        self.assertEqual({value["state"] for value in self.rounds(1490)}, {"running"})
        value = self.rounds(10)[-1]
        self.assertEqual((value["state"], value["before"], value["days"][6]), ("over", 1500_000, 25))
        self.assertEqual(played, [T + 1500], "once")
        self.rounds(120)
        self.assertEqual(len(played), 1)

    def test_it_wakes_for_zero(self):
        self.assertEqual(stopwatch.until_next_look(T), stopwatch.ROUND)
        stopwatch.act("length", 1)
        stopwatch.act("start")
        self.assertEqual(stopwatch.until_next_look(T + 45), stopwatch.ROUND)
        self.assertAlmostEqual(stopwatch.until_next_look(T + 53.4), 6.6 + stopwatch.LATE, places=3)
        self.assertEqual(stopwatch.until_next_look(T + 70), stopwatch.LATE, "never less than nothing")

    def test_no_sound_for_nobody(self):
        for name, before in (("locked", lambda: setattr(self, "locked", True)), ("asleep", lambda: setattr(self, "now", self.now + 900)), ("off", None)):
            with self.subTest(name):
                played = self.played()
                if name == "off":
                    (stopwatch.tasks.HOME / "config.json").write_text(json.dumps({"stopwatch": {"enabled": True, "sound": False}}))
                stopwatch.act("length", 25)
                stopwatch.act("start")
                self.rounds(1490)
                if before:
                    before()
                self.rounds(30)
                self.assertEqual(played, [])
                self.locked = False
                stopwatch.act("finish")
                self.now += 100

    def test_a_break(self):
        played = self.played()
        stopwatch.act("length", 1)
        stopwatch.act("start")
        self.rounds(60)
        stopwatch.act("break")
        self.assertEqual((self.sent[-1]["state"], self.sent[-1]["rest"], self.sent[-1]["days"][6]), ("idle", (self.now + stopwatch.REST) * 1000, 1))
        self.assertEqual(len(self.rounds(stopwatch.REST - 10)[stopwatch.REST // stopwatch.AGAIN:]), 0)
        self.assertIsNone(self.rounds(20)[-1]["rest"])
        self.assertEqual(len(played), 2)

    def test_more_and_again(self):
        self.played()
        stopwatch.act("length", 25)
        stopwatch.act("start")
        stopwatch.act("more")
        stopwatch.act("more")
        self.assertEqual((self.sent[-1]["length"], self.sent[-1]["asked"]), (35 * 60_000, 25))
        self.rounds(600)
        stopwatch.act("again")
        self.assertEqual((self.sent[-1]["length"], self.sent[-1]["since"], self.sent[-1]["days"][6]), (1500_000, self.now * 1000, 10))

    def test_what_the_system_says(self):
        mock.patch.stopall()
        first = stopwatch.awake()
        self.assertGreater(first, 0)
        self.assertGreaterEqual(stopwatch.awake(), first)
        if sys.platform == "darwin":
            self.assertIn(stopwatch.is_locked(), (True, False))
            self.assertIn(stopwatch.is_dark(), (True, False))


WINDOW = '''"""In place of the real one: types what is in the file `types`, once it is there."""
import os, time
from pathlib import Path
HOME = Path(os.environ["DEKKO_HOME"])
def programs(*_): return [] if (HOME / "no window").exists() else [["x"]]
def ask(text, seconds, goes_on):
    if (HOME / "broken").exists(): return None
    (HOME / "window").write_text(text)
    while goes_on():
        if (HOME / "types").exists():
            typed = (HOME / "types").read_text(encoding="utf-8"); (HOME / "types").unlink(); return typed
        time.sleep(.03)
    (HOME / "window").unlink()
    return ""
'''


class Taps(unittest.TestCase):
    """The program itself, as the phone starts it."""

    def setUp(self):
        self.box = FakePhoneBox().__enter__()
        self.addCleanup(self.box.__exit__)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.away, folder)
        self.home = Path(folder.name)
        self.private = self.home / ("Dekko" if sys.platform == "win32" else ".config/dekko")
        (self.home / "lib").mkdir()
        for file, name in (("tasks.py", "dekko_tasks.py"), ("notes.py", "notes.py"), ("stopwatch.py", "dekko_stopwatch.py")):      # as the installer names them
            shutil.copy(ROOT / "src/dekko" / file, self.home / "lib" / name)
        (self.home / "lib/dekko_window.py").write_text(WINDOW, encoding="utf-8")
        if sys.platform != "darwin":      # there it says whether the computer is locked. On a Mac the program knows that by itself
            shutil.copytree(ROOT / "helper/dekko_helper", self.home / "lib/dekko_helper", ignore=shutil.ignore_patterns("__pycache__"))
        self.env = {**os.environ, "HOME": str(self.home), "APPDATA": str(self.home), "LOCALAPPDATA": str(self.home), "DEKKO_HOME": str(self.home)}
        (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address, "stopwatch": {"enabled": True, "names": ["Writing", "Étude 🎹"]}}, ensure_ascii=False), encoding="utf-8")
        self.box.pushed["dekko-tasks"] = {"data": {"today": [{"n": 5, "text": "Send the [poster](https://example.com) to **Maya**"}], "inbox": [{"n": 6, "text": "Later"}]}, "at": 0}

    def away(self, folder):
        """The window is a program of its own, and may write its last word when the test is over already."""
        for tries_left in reversed(range(50)):
            try:
                return folder.cleanup()
            except OSError:
                if not tries_left:
                    raise
                time.sleep(.1)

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
        self.assertEqual(self.start("toggle").stdout, "The stopwatch is paused\n", "for whoever has no phone in sight")
        self.assertEqual(self.start("toggle").stdout, "The stopwatch runs\n")

    def test_the_key_while_there_is_no_stopwatch(self):
        for chosen in ({"stopwatch": {"enabled": False}}, {}):
            (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address, **chosen}))
            done = self.start("toggle")
            self.assertEqual((done.returncode, "dekko settings" in done.stderr, (self.home / "state/stopwatch.json").exists()), (1, True, False), done.stderr)

    def test_a_file_that_cannot_be_written(self):
        """Excel on Windows keeps a file it shows for itself. Here a folder stands in its way."""
        self.tap("start", "5")
        self.began(600)
        (self.private / "stopwatch.csv").mkdir(parents=True)
        value = self.tap("finish")
        self.assertEqual((value["state"], sum(value["days"])), ("idle", 10), "it counts, although it is not in the file yet")
        self.assertEqual(self.tap("undo")["state"], "running", "it can be taken back all the same")
        self.tap("finish")
        (self.private / "stopwatch.csv").rmdir()
        for _ in range(2):
            self.assertEqual(sum(self.tap("sync")["days"]), 10)
        self.assertEqual((self.private / "stopwatch.csv").read_text(encoding="utf-8").count("Send the poster"), 1 if date.fromtimestamp(time.time() - 600) == date.today() else 2)

    def test_a_tile_starts_and_is_remembered(self):
        value = self.tap("timer", "45")
        self.assertEqual((value["state"], value["length"], value["name"], value["choice"], value["timed"], value["custom"]), ("running", 45 * 60_000, "", 45, 45, 0))
        value = self.tap("timer", "35")
        self.assertEqual((value["length"], value["timed"], value["custom"]), (35 * 60_000, 35, 35), "one that is not among the lengths is the sixth tile")
        self.assertEqual(self.tap("timer", "25")["custom"], 35, "and stays there")

    def test_a_task_and_a_name_with_a_length(self):
        value = self.tap("task", "5045")
        self.assertEqual((value["name"], value["task"], value["length"], value["times"]), ("Send the poster to Maya", 5, 45 * 60_000, [["Send the poster to Maya", 45]]))
        value = self.tap("named", "2090")
        self.assertEqual((value["name"], value["task"], value["length"], value["times"][0]), ("Étude 🎹", 0, 90 * 60_000, ["Étude 🎹", 90]))
        value = self.tap("task", "6000")
        self.assertEqual((value["name"], value["task"], value["length"], value["choice"]), ("Later", 6, 0, 0), "no minutes: a stopwatch")

    def test_said_while_it_runs_and_after_the_end(self):
        self.tap("timer", "25")
        self.began(600)
        value = self.tap("for-task", "5")
        self.assertEqual((value["state"], value["name"], value["task"], value["length"]), ("running", "Send the poster to Maya", 5, 25 * 60_000))
        self.assertEqual(self.tap("for-name", "0")["name"], "")
        self.tap("finish")
        file = self.private / "stopwatch.csv"
        self.assertNotIn("Writing", file.read_text(encoding="utf-8"))
        value = self.tap("for-name", "1")
        self.assertEqual((value["state"], value["undo"]["name"], value["names"]), ("idle", "Writing", [["Writing", 10]]))
        lines = file.read_text(encoding="utf-8").splitlines()
        self.assertEqual((len(lines), lines[-1].split(",")[-1]), (2 if date.fromtimestamp(time.time() - 600) == date.today() else 3, "Writing"), "the same line, now with the name")

    def test_a_name_after_the_end_where_the_file_was_changed(self):
        self.tap("timer", "25")
        self.began(600)
        self.tap("finish")
        file = self.private / "stopwatch.csv"
        file.write_text(file.read_text(encoding="utf-8") + "2026-01-01 10:00,2026-01-01 10:30,30,By hand\n", encoding="utf-8")
        before = file.read_text(encoding="utf-8")
        self.tap("for-name", "1")
        self.assertEqual(file.read_text(encoding="utf-8"), before, "nothing in it is touched")

    # ---- a new name, typed on the computer

    def said(self, true, what, seconds=8):
        """Until the phone has heard something this is true of."""
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            value = self.box.pushed["dekko-stopwatch"]["data"]
            if true(value):
                return value
            time.sleep(.03)
        self.fail(f"never: {what}")

    def types(self, text):
        end = time.monotonic() + 8
        while not (self.home / "window").exists():
            self.assertLess(time.monotonic(), end, "no window")
            time.sleep(.03)
        part = self.home / "types.part"
        part.write_text(text, encoding="utf-8")
        part.rename(self.home / "types")

    def names(self):
        return json.loads((self.home / "config.json").read_text(encoding="utf-8"))["stopwatch"]["names"]

    def test_a_new_name_starts_and_stays(self):
        value = self.tap("new", "25")
        self.assertEqual((value["state"], value["asking"]["why"], value["own"]), ("idle", "", ["Writing", "\u00c9tude \U0001f3b9"]))
        self.assertLess(abs(value["asking"]["at"] - time.time() * 1000), 20_000)
        self.types("Learn guitar")
        value = self.said(lambda value: value["state"] == "running", "it runs")
        self.assertEqual((value["name"], value["length"], value["asking"], value["own"][-1], value["times"]), ("Learn guitar", 25 * 60_000, None, "Learn guitar", [["Learn guitar", 25]]))
        self.assertEqual(self.names()[-1], "Learn guitar")
        self.assertEqual(self.tap("named", "3000")["name"], "Learn guitar", "and has a number like the others")

    def test_the_same_name_is_there_once(self):
        self.tap("new", "0")
        self.types("writing")
        value = self.said(lambda value: value["state"] == "running", "it runs")
        self.assertEqual((value["name"], value["length"], len(value["own"])), ("Writing", 0, 2), "as it was written the first time")

    def test_a_new_name_for_what_runs(self):
        self.tap("timer", "45")
        self.began(600)
        self.tap("for-new")
        self.types("Learn guitar")
        value = self.said(lambda value: value["name"], "the name")
        self.assertEqual((value["state"], value["name"], value["length"], value["own"][-1]), ("running", "Learn guitar", 45 * 60_000, "Learn guitar"))

    def test_a_new_name_for_what_was_finished(self):
        """However long somebody types: it was asked in time."""
        self.tap("timer", "45")
        self.began(600)
        self.tap("finish")
        self.tap("for-new")
        file = self.home / "state/stopwatch.json"
        state = json.loads(file.read_text(encoding="utf-8"))
        state["undo"]["until"] -= stopwatch.UNDO + 20
        state["asking"]["now"] -= stopwatch.UNDO + 20
        file.write_text(json.dumps(state), encoding="utf-8")
        self.types("Learn guitar")
        self.said(lambda value: value["asking"] is None, "answered")
        self.assertIn(",Learn guitar", (self.private / "stopwatch.csv").read_text(encoding="utf-8"))

    def test_a_new_name_comes_too_late(self):
        """What it was for is gone, and something else runs: that one is left alone."""
        self.tap("timer", "45")
        self.began(600)
        self.tap("for-new")
        self.tap("finish")
        self.tap("named", "1025")
        self.types("Learn guitar")
        value = self.said(lambda value: value["asking"] is None, "answered")
        self.assertEqual((value["name"], value["own"][-1]), ("Writing", "Learn guitar"))

    def test_escape_and_the_phone_takes_it_back(self):
        self.tap("new", "25")
        self.types("")
        value = self.said(lambda value: value["asking"] is None, "answered")
        self.assertEqual((value["state"], len(value["own"])), ("idle", 2))
        (self.home / "window").unlink()
        self.tap("new", "25")
        end = time.monotonic() + 8
        while not (self.home / "window").exists() and time.monotonic() < end:
            time.sleep(.03)
        self.assertIsNone(self.tap("cancel-new")["asking"])
        while (self.home / "window").exists() and time.monotonic() < end:
            time.sleep(.03)
        self.assertFalse((self.home / "window").exists(), "the window has gone")

    def test_two_taps_open_one_window(self):
        first = self.tap("new", "25")["asking"]["at"]
        self.assertEqual(self.tap("new", "25")["asking"]["at"], first)
        self.types("Learn guitar")
        self.said(lambda value: value["state"] == "running", "it runs")
        self.assertEqual(self.names().count("Learn guitar"), 1)

    def test_nothing_to_ask_with(self):
        (self.home / "no window").touch()
        self.assertEqual(self.tap("new", "25")["asking"]["why"], "nowhere")
        self.assertIsNone(self.tap("cancel-new")["asking"])
        (self.home / "no window").unlink()
        (self.home / "broken").touch()
        self.tap("new", "25")
        value = self.said(lambda value: (value["asking"] or {}).get("why"), "why")
        self.assertEqual((value["asking"]["why"], value["state"]), ("nowhere", "idle"), "it is there and cannot draw one")
        self.assertIsNone(self.tap("cancel-new")["asking"])

    def test_the_phone_knows_that_it_was_asked(self):
        """Also when the window was closed before the phone heard of it."""
        before = self.tap("sync")["opened"]
        first = self.tap("new", "25")
        self.assertEqual((before, first["opened"]), (0, first["asking"]["at"]))
        self.assertEqual(self.tap("cancel-new")["opened"], first["opened"])

    def test_a_window_nobody_closed_is_forgotten(self):
        file = self.home / "state/stopwatch.json"
        self.tap("sync")
        state = json.loads(file.read_text(encoding="utf-8"))
        file.write_text(json.dumps({**state, "asking": {"at": time.time() * 1000 - 200_000, "now": time.time() - 200, "why": "", "minutes": 0, "of": None}}), encoding="utf-8")
        self.assertIsNone(self.tap("sync")["asking"])
        self.assertEqual(self.tap("new", "25")["asking"]["why"], "", "and a new one opens")
        self.tap("cancel-new")

    def test_a_name_is_removed(self):
        self.tap("named", "2025")
        self.began(600)
        self.tap("finish")
        value = self.tap("forget", "2")
        self.assertEqual((value["own"], value["names"]), (["Writing"], [["\u00c9tude \U0001f3b9", 10]]), "its hours stay")
        self.assertEqual(self.tap("forget", "9")["own"], ["Writing"])
        self.assertEqual(self.names(), ["Writing"])

    def test_settings_from_the_phone(self):
        """They go into both files: the one `dekko settings` shows, and the one that is installed."""
        self.private.mkdir(parents=True, exist_ok=True)
        own = self.private / "config.json"
        own.write_text(json.dumps({"$schema": "x", "shortcuts": {"grid": []}, "stopwatch": {"enabled": True, "names": ["Étude 🎹"]}}, indent=2, ensure_ascii=False), encoding="utf-8")
        value = self.tap("goal", "6")
        self.assertEqual((value["goal"], value["sound"], value["tasks"], value["inbox"]), (360, True, True, False))
        for word, key in (("sound", "sound"), ("tasks", "tasks"), ("line", "line")):
            self.assertIs(self.tap(word, "0")[key], False)
        self.assertIs(self.tap("inbox", "1")["inbox"], True)
        for file in (own, self.home / "config.json"):
            self.assertEqual({key: value for key, value in json.loads(file.read_text(encoding="utf-8"))["stopwatch"].items() if key not in ("enabled", "names")}, {"goal": 6, "sound": False, "tasks": False, "line": False, "inbox": True})
        self.assertEqual(list(json.loads(own.read_text(encoding="utf-8"))), ["$schema", "shortcuts", "stopwatch"], "all else as it was, and in its order")
        self.assertIn('  "stopwatch": {', own.read_text(encoding="utf-8"), "still a file for people")

    def test_settings_where_the_users_file_is_no_json(self):
        self.private.mkdir(parents=True, exist_ok=True)
        (self.private / "config.json").write_text("{ // mine", encoding="utf-8")
        self.assertEqual(self.tap("goal", "3")["goal"], 180)
        self.assertEqual((self.private / "config.json").read_text(encoding="utf-8"), "{ // mine")

    def test_an_update_while_something_runs(self):
        """What 1.25.0 wrote down knows nothing of timers. The time goes on, and so does an end that is taken back."""
        (self.home / "state").mkdir()
        old = {"name": "Write the talk", "stretches": [], "since": int(time.time()) - 600, "held": None}
        for state in ({"session": old, "undo": None}, {"session": None, "undo": {"session": old, "lines": [], "name": "Write the talk", "minutes": 0, "until": int(time.time()) + 50}}):
            (self.home / "state/stopwatch.json").write_text(json.dumps({"unsaved": [], "seen": None, "awake": None, "left": None, "anyway": False, **state}))
            if not state["session"]:
                self.tap("undo")
            value = self.tap("sync")
            self.assertEqual((value["state"], value["name"], value["length"]), ("running", "Write the talk", 0))
        self.assertEqual(sum(self.tap("finish")["days"]), 10)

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
        for words in ([], ["start"], ["start", "x"], ["name", "0"], ["delete"], ["start", "1", "2"], ["length"], ["length", "601"], ["more", "5"], ["timer", "0"], ["timer", "601"], ["task", "999"], ["task", "5601"], ["named", "0"], ["for-task"], ["goal", "25"], ["sound", "2"], ["new"], ["new", "601"], ["for-new", "1"], ["forget", "0"], ["line", "2"]):
            self.assertNotEqual(self.start(*words).returncode, 0, words)


if __name__ == "__main__":
    unittest.main()
