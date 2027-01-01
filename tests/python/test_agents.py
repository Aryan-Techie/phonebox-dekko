"""What agents and extenders are told has to be true: the schemas, the examples, and the files that AGENTS.md names."""
import copy
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from helpers import CONFIG, ROOT, THEIRS, Home  # first: it puts the rest on the path
from phonebox import FakePhoneBox
from releases import Maker
from schema import problems

from dekko import cli, config, icons, pages, updates
from dekko.computer import computer

SCHEMAS = {name: json.loads((ROOT / f"docs/schemas/{name}.schema.json").read_text(encoding="utf-8")) for name in ("config", "popup", "release")}
DECKS = sorted((ROOT / "examples/decks").glob("*.json"))
APP = {"name": "A", "app": "A"}


def deck(**more):
    return {"shortcuts": {"grid": [APP]}, **more}


def grid(**item):
    return {"shortcuts": {"grid": [{"name": "A", **item}]}}


GOOD = (deck(), CONFIG, deck(**{"$schema": "x", "$comment": "x"}), deck(theme={"background": "#000000", "foreground": "#FFFFFF", "red": "#ff0000"}), deck(theme="nord"), deck(wallpaper="phonebox"), deck(wallpaper=True), deck(font="Inter"), deck(font=None),
        deck(clock="24h", locale="de", weekStarts="sunday"), deck(standby={"whenAway": 0, "darkAfter": 600, "quotes": [["a", "b"]]}), deck(standby={"quotes": []}), deck(updates={"check": True}),
        deck(music={"coverSearch": "US"}), deck(tablet={"beside": "none"}), deck(tasks={"enabled": True, "from": "notes", "notes": "~/todo.txt"}), deck(meetings={"links": [{"name": "H", "host": "h.example.com"}]}),
        deck(meetings={"calendars": [{"name": "Work", "include": ["Team"]}]}), deck(controls={"screenshot": "shottr://grab/area", "hideOutputs": ["HDMI"]}), grid(url="http://localhost:3000", match="x", browser="y"),
        grid(run="echo 1", glyph="rocket", colours=["#5e5ce6", "#3634a3"]), grid(path="~/x", icon="~/x.png"),
        {"shortcuts": {"grid": [APP], "more": [{"name": "B", "grid": [APP]}, {"name": "C", "grid": [APP], "dock": []}]}})
BAD = (deck(colour=1), deck(phonebox="http://192.0.2.1:8765"), deck(clock="12"), deck(weekStarts="friday"), deck(weekStarts=0), deck(locale="english please"), deck(font="a'); @import url("), deck(theme="blue"), deck(theme={"background": "#000000"}),
       deck(theme={"background": "black", "foreground": "#ffffff"}), deck(wallpaper="desktop"), deck(wallpaper=None), deck(wallpaper=1), deck(browsers=[]), deck(tasks={"enabled": "yes"}), deck(tasks={"from": "paper"}), deck(tasks={"lists": "Home"}), deck(meetings={"minutesBefore": 31}),
       deck(meetings={"calendars": [{"name": "Work"}]}), deck(meetings={"links": [{"name": "H", "host": "h", "more": 1}]}), deck(music={"coverSearch": "us"}), deck(standby={"whenAway": -1}), deck(standby={"whenAway": True}),
       deck(standby={"quotes": [["a"]]}), deck(tablet={"beside": "both"}), deck(live={"ignore": [""]}), deck(updates={"check": "weekly"}), deck(updates=True), deck(controls={"screenshot": "grab it"}), grid(), grid(app="b", run="a"),
       grid(run="one\ntwo"), grid(url="javascript:alert(1)"), grid(app="a", match="b"), grid(app="a", colours=["#fff", "#000"]), grid(app="a", color="#fff"), {"shortcuts": {"grid": [APP] * 13}}, {"shortcuts": {"dock": [APP] * 7}},
       {"shortcuts": {"grid": [APP], "more": [{"grid": [APP]}]}}, {"shortcuts": {"grid": [APP], "more": [{"name": "B", "grid": [APP], "pages": 1}]}}, {"shortcuts": {"grid": [APP], "more": [{"name": "B", "grid": [APP]}] * 5}}, [], None)


class Schemas(unittest.TestCase):
    def test_the_schema_and_the_program_say_the_same(self):
        for value in GOOD:
            with self.subTest(good=value):
                config.check(copy.deepcopy(value))
                self.assertEqual(problems(value, SCHEMAS["config"]), [])
        for value in BAD:
            with self.subTest(bad=value):
                self.assertTrue(problems(value, SCHEMAS["config"]))
                with self.assertRaises(config.ConfigError):
                    config.check(copy.deepcopy(value))

    def test_it_knows_every_setting_and_its_default(self):
        def look(defaults, known, where=""):
            self.assertEqual(set(defaults), set(known["properties"]) - {"$comment", "$schema"}, where)
            for name, value in defaults.items():
                rule = known["properties"][name]
                if isinstance(value, dict):
                    look(value, rule, f"{where}{name}.")
                else:
                    self.assertEqual(problems(value, rule, SCHEMAS["config"]), [], where + name)
                    if "default" in rule and name not in computer.DEFAULTS:
                        self.assertEqual(rule["default"], value, where + name)
        look(config.DEFAULTS, SCHEMAS["config"])

    def test_a_release_fits_its_schema(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(updates, "KEYS", Path(folder, "keys")):
            maker = Maker()
            updates.KEYS.write_text(maker.line)
            release = maker.publish(Path(folder), "99.0.0")
            self.assertEqual(problems(release, SCHEMAS["release"]), [])
            for part, value in (("version", "1.0"), ("commit", "main"), ("date", "soon"), ("name", "x"), ("news", None), ("archive", {"name": "a", "size": 0, "sha256": "0" * 64})):
                wrong = {**release, part: value}
                self.assertTrue(problems(wrong, SCHEMAS["release"]), part)
                with self.assertRaises(updates.UpdateError):
                    updates.read(json.dumps(wrong).encode(), maker.sign(json.dumps(wrong).encode()))


class Examples(unittest.TestCase):
    def test_decks(self):
        self.assertGreaterEqual(len(DECKS), 4)
        table = (ROOT / "examples/README.md").read_text(encoding="utf-8")
        for file in [*DECKS, ROOT / "config.example.json", ROOT / "demo/config.json"]:
            with self.subTest(file=file.name):
                raw = json.loads(file.read_text(encoding="utf-8"))
                self.assertEqual(problems(raw, SCHEMAS["config"]), [])
                chosen = config.load(file)
                self.assertIn("shortcuts", pages.build_pages(chosen, icons.pictures(chosen)))
                self.assertTrue(file not in DECKS or f"(decks/{file.name})" in table)

    def test_the_popup(self):
        with FakePhoneBox() as box:
            done = subprocess.run([sys.executable, str(ROOT / "examples/popup/popup.py"), "Backup finished", "212 GB", "--badge", "done", "--detail", "Drive", "Attic", "--port", box.address.rpartition(":")[2]],
                                  env={**os.environ, "http_proxy": "http://127.0.0.1:9"}, capture_output=True, text=True)
            self.assertEqual(done.returncode, 0, done.stderr)
            sent = box.pushed["dekko-notify"]["data"]
        self.assertEqual(problems(sent, SCHEMAS["popup"]), [])
        self.assertEqual((sent["title"], sent["details"]), ("Backup finished", [["Drive", "Attic"]]))
        self.assertTrue(problems({"id": 1, "title": "x", "badge": "red"}, SCHEMAS["popup"]))


class Told(unittest.TestCase):
    """AGENTS.md and the docs beside it."""
    PAGES = ("AGENTS.md", "CONTRIBUTING.md", "docs/EXTENDING.md", "docs/UPDATING.md", "docs/RELEASING.md", "docs/ARCHITECTURE.md")

    def test_every_file_they_name_is_there(self):
        for name in self.PAGES:
            text = (ROOT / name).read_text(encoding="utf-8")
            named = {part for part in re.findall(r"`((?:[\w.-]+/)+[\w.-]*)`", text) if part.split("/")[0] in {place.name for place in ROOT.iterdir()} - {"build"}}
            linked = {(ROOT / name).parent / link.split("#")[0] for link in re.findall(r"\]\(([^)]+)\)", text) if not link.startswith(("http", "#"))}
            for place in {ROOT / part for part in named} | linked:
                self.assertTrue(place.exists(), f"{name} names {place}")

    def test_every_command_they_name_is_there(self):
        with mock.patch("sys.stdout"), mock.patch("sys.stderr"):
            for name in (*self.PAGES, "README.md", "docs/SETUP.md", "examples/README.md"):
                for words in re.findall(r"(?:^|`)(?:\./)?dekko ([a-z][^`\n#]*)", (ROOT / name).read_text(encoding="utf-8"), re.M):
                    with self.subTest(page=name, words=words), self.assertRaises(SystemExit) as end:
                        cli.main([*words.split(), "--help"])
                    self.assertEqual(end.exception.code, 0, f"{name}: dekko {words}")

    def test_agents_md_stays_short(self):
        self.assertLess(len((ROOT / "AGENTS.md").read_text(encoding="utf-8").splitlines()), 100)


@unittest.skipIf(sys.platform == "win32", "the stand-ins are shell scripts")
class SafeWay(unittest.TestCase):
    """docs/EXTENDING.md: look, check a copy, show it. All of that changes nothing."""

    def test_it(self):
        with FakePhoneBox(copy.deepcopy(THEIRS)) as box:
            home = Home(box, CONFIG)
            self.addCleanup(home.close)
            before = sorted((str(path), path.read_bytes()) for path in home.path.rglob("*") if path.is_file())
            self.assertEqual(home.dekko("status", "--json"), 0, home.said)
            facts = json.loads(home.said)
            self.assertEqual((facts["installed"], facts["config"]["problem"], facts["phonebox"]["tested"], facts["newer"]), (None, None, True, None))
            self.assertEqual(home.dekko("check"), 0, home.said)
            self.assertIn("is fine: 2 in the grid", home.said)
            copied = home.path / "deck.json"
            copied.write_text(json.dumps(deck(clock="noon")))
            self.assertEqual(home.dekko("check", str(copied)), 1)
            self.assertIn('clock must be "12h" or "24h"', home.said)
            copied.write_text(json.dumps(deck(shortcuts={"grid": [{"name": "Ours", "run": "make it", "glyph": "rocket"}]})))
            self.assertEqual(home.dekko("check", str(copied)), 0, home.said)
            self.assertEqual(home.dekko("demo", "--build-only", "--config", str(copied), "--out", str(home.path / "deck.html")), 0, home.said)
            shown = (home.path / "deck.html").read_text(encoding="utf-8")
            self.assertIn("Ours", shown)
            self.assertNotIn("make it", shown, "a page never holds a command")
            for made in (copied, home.path / "deck.html"):
                made.unlink()
            self.assertEqual(sorted((str(path), path.read_bytes()) for path in home.path.rglob("*") if path.is_file()), before)
            self.assertEqual((box.settings, box.pushed), (THEIRS, {}))


if __name__ == "__main__":
    unittest.main()
