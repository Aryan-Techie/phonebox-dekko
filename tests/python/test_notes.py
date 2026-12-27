import json
import os
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from unittest import mock
from urllib.parse import quote

from helpers import ROOT
from phonebox import FakePhoneBox

from dekko import notes

TODAY = date(2026, 12, 25)      # a Friday


class Folder(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name).resolve()

    def write(self, name, text):
        path = self.home / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode())
        return path

    def lists(self, place, today=TODAY):
        return notes.Notes(self.home / place).lists(today)

    def texts(self, place, today=TODAY):
        return [[task["text"] for task in some] for some in self.lists(place, today)]


class Reading(Folder):
    def test_a_file_with_boxes(self):
        self.write("todo.md", "\n".join([
            "# Home", "- [ ] Water the plants 📅 2026-12-25 🔼 🔁 every 3 days", "- [x] Buy milk", "- [ ] Fix the *door* #tools #later", "    Oil is in the hall",
            "  - [ ] Find the oil", "- Not a task", "## Work", "1. [ ] Call [[People/Maya|Maya]] about [[Workshop#Plan]] 📅 2026-12-24 ⏫ ^call-1", "> - [ ] In a quote",
            "```", "- [ ] An example", "```", "- [ ]", "- [-] Dropped", "* [/] Half done [due:: 2027-01-05] [priority:: highest]", "- [ ] Later 🛫 2026-12-30"]))
        now, waiting = self.lists("todo.md")
        self.assertEqual([(task["text"], task["due"], task["priority"], task["project"], task["again"]) for task in now], [
            ("Call Maya about Workshop", "2026-12-24", 2, "Work", ""), ("Water the plants", "2026-12-25", 3, "Home", "every 3 days")])
        self.assertEqual([(task["text"], task["child"], task["labels"], task["note"]) for task in waiting], [
            ("Fix the *door*", False, ["tools", "later"], "Oil is in the hall"), ("Find the oil", True, [], ""), ("In a quote", False, [], "")])

    def test_boxes_in_blocks_of_code_are_examples(self):
        for text, wanted in {
            "- [ ] A\n```npm install```\n- [ ] B": ["A", "B"],      # code in a line of its own opens no block
            "```\n- [ ] no\n```\n- [ ] A": ["A"], "~~~ a`b\n- [ ] no\n~~~\n- [ ] A": ["A"],
            "````\n```\n- [ ] no\n```\n- [ ] no\n````\n- [ ] A": ["A"], "```\n```sh\n- [ ] no\n```\n- [ ] A": ["A"], "```\n~~~\n- [ ] no\n```\n- [ ] A": ["A"],
            "> ```\n> - [ ] no\n> ```\n> - [ ] A": ["A"], "> ```\n> - [ ] no\n\n- [ ] A": ["A"], "```\n> ```\n- [ ] no\n```\n- [ ] A": ["A"],
        }.items():
            self.write("a.md", text)
            self.assertEqual(self.texts("a.md"), [[], wanted], text)

    def test_planned_is_not_late_before_it_is_due(self):
        self.write("a.md", "- [ ] Planned ⏳ 2026-12-20 📅 2027-01-05\n- [ ] Only planned ⏳ 2026-12-20\n- [ ] Late ⏳ 2026-12-20 📅 2026-12-22\n- [ ] Not yet ⏳ 2026-12-28 📅 2027-01-05\n")
        self.assertEqual({task["text"]: task["due"] for task in self.lists("a.md")[0]}, {"Planned": "2026-12-25", "Only planned": "2026-12-20", "Late": "2026-12-22"})
        self.assertEqual(self.lists("a.md")[1], [])

    def test_a_vault(self):
        self.write("Vault/.obsidian/app.json", json.dumps({"userIgnoreFilters": ["Old/", "/^x/"]}))
        self.write("Vault/.obsidian/templates.json", json.dumps({"folder": "Templates"}))
        self.write("Vault/.obsidian/plugins/obsidian-tasks-plugin/data.json", json.dumps({"globalFilter": "#task"}))
        self.write("Vault/Garden.md", "- [ ] #task Plant tulips\n- [ ] Only a list\n- [ ] Order soil #task #shop 📅 2026-12-25\n")
        self.write("Vault/Old/Gone.md", "- [ ] Old #task\n")
        self.write("Vault/Templates/Day.md", "- [ ] Template #task\n")
        self.write("Vault/.trash/Bin.md", "- [ ] Bin #task\n")
        for days, text in ((0, "Now"), (3, "Three days ago"), (30, "Last month"), (-1, "Tomorrow")):
            self.write(f"Vault/Daily/{TODAY - timedelta(days=days)}.md", f"- [ ] {text} #task\n")
        now, waiting = self.lists("Vault")
        self.assertEqual([(task["text"], task["due"], task["project"], task["labels"]) for task in now], [
            ("Three days ago", "2026-12-22", "", []), ("Now", "2026-12-25", "", []), ("Order soil", "2026-12-25", "Garden", ["shop"])])
        self.assertEqual([task["text"] for task in waiting], ["Plant tulips"])

    def test_todo_txt(self):
        self.write("todo.txt", "(A) 2026-12-01 Call Mom +Family @phone due:2026-12-25\nx 2026-12-02 Done thing\n\nBuy 2 + 3 lamps\nLater t:2027-01-01\nWater rec:+1w due:2026-12-24\n")
        now, waiting = self.lists("todo.txt")
        self.assertEqual([(task["text"], task["priority"], task["project"], task["labels"], task["again"]) for task in now], [
            ("Water", 4, "", [], "every week"), ("Call Mom", 1, "Family", ["phone"], "")])
        self.assertEqual([task["text"] for task in waiting], ["Buy 2 + 3 lamps"])

    def test_what_was_read_is_kept_until_it_changes(self):
        path = self.write("Notes/a.md", "- [ ] One\n")
        reader, read = notes.Notes(self.home / "Notes"), []
        parse, reader.parse = reader.parse, lambda path, vault: read.append(path.name) or parse(path, vault)
        reader.lists(TODAY), reader.lists(TODAY)
        self.assertEqual(read, ["a.md"])
        path.write_text("- [ ] One\n- [ ] Two\n")
        self.assertEqual([task["text"] for task in reader.lists(TODAY)[1]], ["One", "Two"])

    def test_nothing_there_is_said_and_not_shown_as_done(self):
        for place in ("nowhere", "nowhere.md"):
            with self.assertRaises(FileNotFoundError):
                self.lists(place)

    def test_the_vaults_obsidian_knows(self):
        self.write("One/a.md", ""), self.write("Two/a.md", "")
        self.write(".config/obsidian/obsidian.json", json.dumps({"vaults": {"a": {"path": str(self.home / "One"), "ts": 1}, "b": {"path": str(self.home / "Two"), "ts": 2}, "c": {"path": "/gone", "ts": 3}}}))
        self.assertEqual([Path(one).name for one in notes.vaults(self.home)], ["Two", "One"])
        self.assertEqual(notes.vaults(self.home / "One"), [])


class Changing(Folder):
    def change(self, text, what, target=None, name="todo.md", of=None):
        """Does it to the task that has this text, or to the first."""
        path = self.write(name, text)
        found = [task for some in self.lists(name) for task in some if of in (None, task["text"])]
        self.known = notes.change(found[0]["id"], what, target, TODAY)
        return path.read_bytes().decode()

    def test_done(self):
        self.assertEqual(self.change("- [ ] Plain\n", "done"), "- [x] Plain\n", "a plain list stays a plain list")
        self.assertEqual(self.change("- [ ] Dated 📅 2026-12-25 ^id\n", "done"), "- [x] Dated 📅 2026-12-25 ✅ 2026-12-25 ^id\n")
        self.assertEqual(self.change("- [ ] Field [due:: 2026-12-25]\n", "done"), "- [x] Field [due:: 2026-12-25] [completion:: 2026-12-25]\n")

    def test_only_its_own_line_changes(self):
        before = "\ufeff# Títle\r\n\r\n- [ ] One  \r\n\t- [ ] Same\r\n> 1) [ ] Same\r\n- [ ] Same\r\nlast without an end"
        after = self.change(before, "done", of="Same")
        self.assertEqual(after, before.replace("\t- [ ] Same", "\t- [x] Same"))

    def test_the_second_of_two_equal_lines(self):
        self.write("a.md", "- [ ] Same\n- [ ] Same\n")
        second = self.lists("a.md")[1][1]
        notes.change(second["id"], "done", None, TODAY)
        self.assertEqual((self.home / "a.md").read_text(), "- [ ] Same\n- [x] Same\n")

    def test_a_line_that_was_edited_is_left_alone(self):
        path = self.write("a.md", "- [ ] One\n")
        task = self.lists("a.md")[1][0]
        path.write_text("- [ ] One more\n")
        with self.assertRaises(notes.Changed):
            notes.change(task["id"], "done", None, TODAY)
        self.assertEqual(path.read_text(), "- [ ] One more\n")

    def test_a_note_that_is_saved_in_the_same_moment(self):
        path = self.write("a.md", "- [ ] One\n")
        task = self.lists("a.md")[1][0]
        with mock.patch.object(notes, "vault_of", lambda _, know=notes.vault_of: (path.write_text("- [ ] One\nand more\n"), know(path))[1]), self.assertRaises(notes.Changed):
            notes.change(task["id"], "done", None, TODAY)
        self.assertEqual(path.read_text(), "- [ ] One\nand more\n")

    def test_bytes_that_are_no_text_stay(self):
        path = self.home / "a.md"
        path.write_bytes(b"caf\xe9\n- [ ] One\n- [ ] Two \xff\n")
        self.assertEqual(self.texts("a.md"), [[], ["One"]])
        notes.change(self.lists("a.md")[1][0]["id"], "done", None, TODAY)
        self.assertEqual(path.read_bytes(), b"caf\xe9\n- [x] One\n- [ ] Two \xff\n")

    def test_what_windows_powershell_writes(self):
        text = "Buy eggs due:2026-12-25\r\nCall Zoë 🌱\r\n"
        for name, mark in (("utf-16-le", b"\xff\xfe"), ("utf-16-be", b"\xfe\xff"), ("utf-8", b"\xef\xbb\xbf")):      # `echo "Buy eggs" > todo.txt` makes the first
            path = self.home / "todo.txt"
            path.write_bytes(mark + text.encode(name))
            self.assertEqual(self.texts("todo.txt"), [["Buy eggs"], ["Call Zoë 🌱"]], name)
            notes.change(self.lists("todo.txt")[1][0]["id"], "done", None, TODAY)
            self.assertEqual(path.read_bytes(), mark + text.replace("Call", "x 2026-12-25 Call").encode(name), name)
        path.write_bytes(b"\xef\xbb\xbfx 2026-12-02 Done\nOpen\n")
        self.assertEqual(self.texts("todo.txt"), [[], ["Open"]], "the mark hides that the first is done")

    def test_a_file_written_in_two_ways(self):
        path, added = self.home / "todo.txt", "Buy eggs\r\nMilk\r\n".encode("utf-16-le")      # `echo "Buy eggs" >> todo.txt`, to a file from another program
        path.write_bytes(b"Pay rent\nCall\n" + added)
        self.assertEqual(self.texts("todo.txt"), [[], ["Pay rent", "Call"]], "only what can be read is shown")
        notes.change(self.lists("todo.txt")[1][0]["id"], "done", None, TODAY)
        self.assertEqual(path.read_bytes(), b"x 2026-12-25 Pay rent\nCall\n" + added)

    def test_dates(self):
        day = date(2027, 1, 2)
        self.assertEqual(self.change("- [ ] Old 📅 2026-12-24 ⏫\n", "weekend", day), "- [ ] Old 📅 2027-01-02 ⏫\n")
        self.assertEqual(self.change("- [ ] New ^x\n", "weekend", day), "- [ ] New 📅 2027-01-02 ^x\n")
        self.assertEqual(self.change("- [ ] Planned ⏳ 2026-12-25 📅 2027-01-09\n", "weekend", day), "- [ ] Planned ⏳ 2027-01-02 📅 2027-01-09\n")
        self.assertEqual(self.change("- [ ] Field (due:: 2026-12-24)\n", "weekend", day), "- [ ] Field (due:: 2027-01-02)\n")
        self.assertEqual(self.change("- [ ] Card @{2026-12-24}\n", "weekend", day), "- [ ] Card @{2027-01-02}\n")
        self.assertEqual(self.change("- [ ] Free ⏳ 2026-12-20 📅 2026-12-24 🔼\n", "no-date"), "- [ ] Free 🔼\n")

    def test_priorities(self):
        self.assertEqual(self.change("- [ ] One 📅 2026-12-25\n", "p1"), "- [ ] One 📅 2026-12-25 🔺\n")
        self.assertEqual(self.change("- [ ] One 🔼 📅 2026-12-25 ^b\n", "p2"), "- [ ] One 📅 2026-12-25 ⏫ ^b\n")
        self.assertEqual(self.change("- [ ] One ⏬\n", "p4"), "- [ ] One\n")
        self.assertEqual(self.change("- [ ] One [due:: 2026-12-25]\n", "p3"), "- [ ] One [due:: 2026-12-25] [priority:: medium]\n")

    def test_what_a_change_leaves_can_be_found_again(self):
        self.change("- [ ] One\n- [ ] Two\n", "p1", of="Two")
        self.assertEqual(notes.change(self.known, "done", None, TODAY).split("\n")[2], "- [x] Two 🔺 ✅ 2026-12-25")

    def test_repeating(self):
        self.assertEqual(self.change("- [ ] Water 🔁 every 3 days ⏳ 2026-12-23 📅 2026-12-24\n", "done"),
                         "- [ ] Water 🔁 every 3 days ⏳ 2026-12-26 📅 2026-12-27\n- [x] Water 🔁 every 3 days ⏳ 2026-12-23 📅 2026-12-24 ✅ 2026-12-25\n")
        self.assertEqual(self.change("- [ ] Water 🔁 every week when done 📅 2026-12-20\n", "done").split("\n")[0], "- [ ] Water 🔁 every week when done 📅 2027-01-01")
        self.assertEqual(self.change("- [ ] Water 🔁 every day 🆔 abc ⛔ x1,x2 ➕ 2026-12-01 📅 2026-12-25 ^w\n", "done").split("\n")[0], "- [ ] Water 🔁 every day ➕ 2026-12-25 📅 2026-12-26", "what names one task is not for the next")
        with self.assertRaises(notes.Changed):
            self.change("- [ ] Pay 🔁 every January on the 15th 📅 2026-12-24\n", "done")
        self.assertIn("- [ ] Pay", (self.home / "todo.md").read_text(), "a rule that is not known is left to Obsidian")

    def test_the_next_one_goes_where_the_vault_has_it(self):
        self.write("V/.obsidian/plugins/obsidian-tasks-plugin/data.json", json.dumps({"recurrenceOnNextLine": True}))
        self.assertEqual(self.change("- [ ] A 🔁 every day 📅 2026-12-25\n", "done", name="V/a.md").split("\n")[1], "- [ ] A 🔁 every day 📅 2026-12-26")
        self.assertEqual(self.change("- [ ] Plain\n", "done", name="V/b.md"), "- [x] Plain ✅ 2026-12-25\n", "its plugin stamps every task")

    def test_todo_txt(self):
        self.assertEqual(self.change("(A) 2026-12-01 Call +Family due:2026-12-25\n", "done", name="todo.txt"), "x 2026-12-25 2026-12-01 Call +Family due:2026-12-25 pri:A\n")
        self.assertEqual(self.change("Water rec:+1w due:2026-12-20\n", "done", name="todo.txt"), "Water rec:+1w due:2026-12-27\nx 2026-12-25 Water rec:+1w due:2026-12-20\n")
        self.assertEqual(self.change("Water rec:1w due:2026-12-20\n", "done", name="todo.txt").split("\n")[0], "Water rec:1w due:2027-01-01")
        self.assertEqual(self.change("Call\n", "p1", name="todo.txt"), "(A) Call\n")
        self.assertEqual(self.change("(A) Call\n", "p4", name="todo.txt"), "Call\n")
        self.assertEqual(self.change("(B) Call\n", "tomorrow", date(2026, 12, 26), name="todo.txt"), "(B) Call due:2026-12-26\n")
        self.assertEqual(self.change("Call due:2026-12-24 @phone\n", "no-date", name="todo.txt"), "Call @phone\n")

    def test_what_opens_it(self):
        self.write("V/.obsidian/app.json", "{}")
        self.assertEqual(notes.address(f"{self.home}/V/a b.md\n0\n- [ ] x"), "obsidian://open?path=" + quote(str(self.home / "V/a b.md"), safe=""))
        self.assertEqual(notes.address(f"{self.home}/todo.txt\n0\nx"), str(self.home / "todo.txt"))


class Rules(unittest.TestCase):
    def test_next_day(self):
        friday, late = TODAY, date(2026, 12, 28)
        for rule, wanted in {
            "every day": "2026-12-26", "every 10 days": "2027-01-04", "every week": "2027-01-01", "every other week": "2027-01-08", "every weekday": "2026-12-28",
            "every week on Monday": "2026-12-28", "every week on Friday": "2027-01-01", "every week on Sat, Tue": "2026-12-26", "every 2 weeks on Monday": "2027-01-04",
            "every week on Mondays and Thursdays": "2026-12-28", "every month": "2027-01-25", "every month on the 1st": "2027-01-01", "every month on the 31st": "2026-12-31",
            "every 3 months on the last": "2026-12-31", "every year": "2027-12-25", "every day when done": "2026-12-29", "Every Week When Done": "2027-01-04",
        }.items():
            self.assertEqual(str(notes.next_day(rule, friday, late)), wanted, rule)
        self.assertEqual(str(notes.next_day("every month", date(2027, 1, 31), late)), "2027-02-28")
        self.assertEqual(str(notes.next_day("every year", date(2028, 2, 29), late)), "2029-02-28")
        for rule in ("every January", "every week on Mo", "every day on Monday", "every month on the second Friday", "every 0 days", "sometimes", "every month on the 32nd"):
            self.assertIsNone(notes.next_day(rule, friday, late), rule)


class OnThePhone(Folder):
    def setUp(self):
        super().setUp()
        self.box = FakePhoneBox().__enter__()
        self.addCleanup(self.box.__exit__)
        self.today = date.today()
        self.note = self.write("My Vault/Garden.md", f"- [ ] Water 📅 {self.today} 🔁 every day\n- [ ] Plant tulips\n- [ ] Order soil\n")
        (self.home / "config.json").write_text(json.dumps({"phonebox": self.box.address, "tasks": {"enabled": True, "from": "notes", "notes": str(self.home / "My Vault")}}))

    def run_tool(self, *words, good=True):
        env = {**os.environ, "HOME": str(self.home), "DEKKO_HOME": str(self.home), "DEKKO_TODOIST": "http://127.0.0.1:9", "PYTHONDONTWRITEBYTECODE": "1"}
        done = subprocess.run([sys.executable, str(ROOT / "src/dekko/tasks.py"), *words], env=env, capture_output=True, text=True, timeout=20)
        self.assertEqual(done.returncode == 0, good, done.stderr)
        return self.box.pushed.get("dekko-tasks", {}).get("data")

    def number(self, text):
        return next(str(row["n"]) for some in ("today", "inbox") for row in self.run_tool("sync")[some] if row["text"] == text)

    def test_lists_without_a_path(self):
        shown = self.run_tool("sync")
        self.assertEqual([row["text"] for row in shown["today"]], ["Water"])
        self.assertEqual([row["text"] for row in shown["inbox"]], ["Plant tulips", "Order soil"])
        self.assertEqual(set(shown["today"][0]), {"n", "text", "note", "priority", "due", "again", "project", "colour", "labels", "child"})
        self.assertEqual(shown["today"][0]["project"], "Garden")
        self.assertNotIn("My Vault", json.dumps(shown))

    def test_done_and_the_next_time(self):
        shown = self.run_tool("done", self.number("Water"))
        self.assertEqual(shown["today"], [])
        self.assertEqual(self.note.read_text().split("\n")[:2], [f"- [ ] Water 📅 {self.today + timedelta(days=1)} 🔁 every day", f"- [x] Water 📅 {self.today} 🔁 every day ✅ {self.today}"])

    def test_a_task_keeps_its_number_when_it_is_moved(self):
        n = self.number("Order soil")
        self.assertEqual({row["text"]: str(row["n"]) for row in self.run_tool("today", n)["today"]}["Order soil"], n)
        self.assertEqual(next(row for row in self.run_tool("p1", n)["today"] if str(row["n"]) == n)["priority"], 1)
        self.assertIn(f"- [ ] Order soil 📅 {self.today} 🔺\n", self.note.read_text())

    def test_many_ticks_at_once_in_one_note(self):
        self.note.write_text("".join(f"- [ ] Number {i} 🔁 every day\n" if i % 3 == 0 else f"- [ ] Number {i}\n" for i in range(12)))
        numbers = [str(row["n"]) for row in self.run_tool("sync")["inbox"]]
        with ThreadPoolExecutor(12) as many:
            list(many.map(lambda n: self.run_tool("done", n), numbers))
        lines = self.note.read_text().splitlines()
        self.assertEqual(sorted(line for line in lines if line.startswith("- [x]")), sorted(f"- [x] Number {i}{' 🔁 every day ✅ ' + str(self.today) if i % 3 == 0 else ''}" for i in range(12)))
        self.assertEqual(len(lines), 16, "and the next time of the four that repeat")

    def test_a_note_that_was_edited_meanwhile(self):
        n = self.number("Plant tulips")
        self.note.write_text(self.note.read_text().replace("tulips", "roses"))
        self.assertIn("Plant roses", [row["text"] for row in self.run_tool("done", n)["inbox"]])
        self.assertIn("- [ ] Plant roses", self.note.read_text())

    def test_a_number_from_todoist_does_nothing(self):
        (self.home / "state").mkdir()
        (self.home / "state/task-ids.json").write_text(json.dumps({"7": "6abc"}))
        before = self.note.read_text()
        self.run_tool("done", "7")
        self.assertEqual(self.note.read_text(), before)


if __name__ == "__main__":
    unittest.main()
