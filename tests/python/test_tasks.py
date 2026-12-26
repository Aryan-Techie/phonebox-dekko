import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

from helpers import ROOT
from phonebox import FakePhoneBox, FakeTodoist

from dekko import tasks

PROJECTS = [{"id": "in", "name": "Inbox", "inbox_project": True, "color": "grey"}, {"id": "st", "name": "Studio", "color": "blue"}]


def task(id, text, project="in", **more):
    return {"id": id, "content": text, "project_id": project, "priority": 1, **more}


class Sync(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox().__enter__()
        self.todoist = FakeTodoist(PROJECTS, [
            task("a", "Late", "st", today=True, priority=4, due={"date": "2026-01-02", "string": "every day", "is_recurring": True}),
            task("b", "Now", "st", today=True, due={"date": "2026-01-03T17:30:00"}, description="first line\nsecond"),
            task("c", "Some day", child_order=2, labels=["x"]),
            task("d", "Child", child_order=1, parent_id="c"),
        ]).__enter__()
        self.addCleanup(self.box.__exit__)
        self.addCleanup(self.todoist.__exit__)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        config = self.home / ("Dekko" if sys.platform == "win32" else ".config/dekko")
        config.mkdir(parents=True)
        (config / "todoist-token").write_text("secret-token\n")
        (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address}))

    def run_tool(self, *words):
        env = {**os.environ, "HOME": str(self.home), "APPDATA": str(self.home), "LOCALAPPDATA": str(self.home), "PYTHONPATH": str(ROOT / "helper"), "DEKKO_HOME": str(self.home), "DEKKO_TODOIST": self.todoist.address, "PYTHONDONTWRITEBYTECODE": "1"}
        done = subprocess.run([sys.executable, str(ROOT / "src/dekko/tasks.py"), *words], env=env, capture_output=True, text=True, timeout=20)
        self.assertEqual(done.returncode, 0, done.stderr)
        return self.box.pushed.get("dekko-tasks", {}).get("data")

    def test_lists(self):
        shown = self.run_tool("sync")
        self.assertEqual([row["text"] for row in shown["today"]], ["Late", "Now"])
        self.assertEqual([row["text"] for row in shown["inbox"]], ["Child", "Some day"])
        late, now = shown["today"]
        self.assertEqual((late["priority"], late["again"], late["project"], late["colour"]), (1, "every day", "Studio", "#4073ff"))
        self.assertEqual((now["priority"], now["note"], now["again"]), (4, "first line", ""))
        self.assertTrue(shown["inbox"][0]["child"])
        self.assertEqual(shown["inbox"][1]["project"], "")

    def test_taps_go_to_the_app_that_may_change_the_reminders(self):
        (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address, "tasks": {"from": "reminders", "lists": []}}))
        for words in (["done", "7"], ["next-week", "12"], ["sync"]):
            self.assertIsNone(self.run_tool(*words), "the app tells the phone, not this")
        self.assertEqual([file.read_text() for file in sorted((self.home / "state/taps").iterdir())], ["done 7", "next-week 12", "sync"])
        self.assertTrue(all(file.suffix == ".tap" for file in (self.home / "state/taps").iterdir()))

    def test_the_width_of_the_lists_is_kept_wherever_the_tasks_are_from(self):
        for source in ({"from": "todoist"}, {"from": "notes", "notes": str(self.home / "nowhere")}, {"from": "reminders", "lists": []}):
            (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address, "tasks": source}))
            for asked, kept in (("62", 62), ("28", 28), ("9", 28), ("99", 72)):
                self.run_tool("split", asked)
                self.assertEqual(self.box.pushed["dekko-tasks-split"]["data"], kept)
        self.assertNotIn("dekko-tasks", self.box.pushed, "nothing is read or asked for it")
        self.assertFalse((self.home / "state/taps").exists())

    def test_the_phone_gets_no_ids_and_no_token(self):
        shown = json.dumps(self.run_tool("sync"))
        self.assertNotIn("secret-token", shown)
        self.assertNotIn('"id"', shown)
        self.assertEqual(self.todoist.tokens, {"Bearer secret-token"})
        ids = self.home / "state/task-ids.json"
        if sys.platform != "win32":      # there the folder is the user's alone
            self.assertEqual(stat.S_IMODE(ids.stat().st_mode), 0o600)

    def test_long_lists_are_cut_and_counted(self):
        self.todoist.page = 50
        self.todoist.tasks = [task(f"t{i}", "Task " + "x" * 280, child_order=i) for i in range(130)]
        shown = self.run_tool("sync")
        self.assertEqual((len(shown["inbox"]), shown["moreInbox"]), (60, 70))
        self.assertNotIn("moreToday", shown)

    def test_long_texts_in_any_script_fit(self):
        self.todoist.tasks = [task(f"t{i}", "Задача " + "ж" * 280, child_order=i, today=True, description="з" * 140, due={"date": "2026-01-03"}) for i in range(80)]
        shown = self.run_tool("sync")
        self.assertGreater(len(shown["today"]), 20)
        self.assertEqual(len(shown["today"]) + shown["moreToday"], 80)
        self.assertEqual(len(shown["inbox"]) + shown["moreInbox"], 80)

    def test_two_tasks_never_share_a_number(self):
        n = tasks.number("a")
        (self.home / "state").mkdir()
        (self.home / "state/task-ids.json").write_text(json.dumps({str(n): "another task"}))
        first = {row["text"]: row["n"] for row in self.run_tool("sync")["today"]}
        self.assertEqual(first["Late"], n + 1)
        self.assertEqual({row["text"]: row["n"] for row in self.run_tool("sync")["today"]}, first, "a task keeps its number")
        self.run_tool("done", str(first["Late"]))
        self.assertNotIn("a", [task["id"] for task in self.todoist.tasks])

    def test_done(self):
        n = next(row["n"] for row in self.run_tool("sync")["today"] if row["text"] == "Now")
        self.assertEqual([row["text"] for row in self.run_tool("done", str(n))["today"]], ["Late"])

    def test_priority_and_dates(self):
        n = str(self.run_tool("sync")["today"][0]["n"])
        self.assertEqual(self.run_tool("p2", n)["today"][0]["priority"], 2)
        self.run_tool("tomorrow", n)
        due = self.todoist.commands[-1]["args"]["due"]
        self.assertEqual(due, {"date": tasks.target_day("tomorrow").isoformat(), "string": "every day", "lang": "en", "is_recurring": True})
        self.run_tool("no-date", n)
        self.assertIsNone(self.todoist.commands[-1]["args"]["due"])

    def test_unknown_number_does_nothing(self):
        self.run_tool("done", "5")
        self.assertEqual(self.todoist.asked, [])


class Dates(unittest.TestCase):
    def test_target_days(self):
        days = {"tuesday": date(2026, 9, 15), "saturday": date(2026, 9, 19), "sunday": date(2026, 9, 20), "monday": date(2026, 9, 21)}
        wanted = {"tuesday": (19, 21), "saturday": (26, 21), "sunday": (26, 21), "monday": (26, 28)}
        for name, today in days.items():
            self.assertEqual((tasks.target_day("weekend", today).day, tasks.target_day("next-week", today).day), wanted[name], name)

    def test_time_and_zone_stay(self):
        day = date(2026, 9, 21)
        self.assertEqual(tasks.due_on(None, day), {"date": "2026-09-21"})
        self.assertEqual(tasks.due_on({"date": "2026-09-15T17:30:00"}, day), {"date": "2026-09-21T17:30:00"})
        moved = tasks.due_on({"date": "2026-09-15T20:00:00Z", "timezone": "Asia/Tokyo"}, day)     # 05:00 on the 16th there
        if tasks.zone_called("Asia/Tokyo"):      # Windows has no list of them: the task then moves by this computer's own days
            self.assertEqual(moved["date"], "2026-09-20T20:00:00Z")
        self.assertEqual((moved["date"][10:], moved["timezone"]), ("T20:00:00Z", "Asia/Tokyo"))


if __name__ == "__main__":
    unittest.main()
