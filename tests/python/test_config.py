import json
import unittest
from unittest import mock

from helpers import CONFIG, ROOT

from dekko import config, icons, keys, pages, settings, stopwatch


class Config(unittest.TestCase):
    def refused(self, value, words):
        with self.assertRaises(config.ConfigError) as caught:
            config.check({**CONFIG, **value})
        self.assertIn(words, str(caught.exception))

    def test_a_first_config_speaks_as_the_computer_does(self):
        def made(*ways):
            with mock.patch.object(config.computer, "ways", lambda: ways), mock.patch.object(config.computer, "first_config", lambda: {"shortcuts": CONFIG["shortcuts"]}):
                first = config.first()
            config.check({**CONFIG, **first})
            return first.get("locale"), first.get("clock")
        self.assertEqual(made("en-US", False), ("en-US", "12h"))
        self.assertEqual(made("en-DE", True), ("en-DE", "24h"))
        for tag, there in (("pt-BR", "Hoje"), ("pt-PT", "Hoje"), ("zh-CN", "今天"), ("zh-Hans-CN", "今天")):
            self.assertEqual(made(tag, True), (tag, "24h"))
            self.assertEqual(pages.words(tag)["Today"], there)
        for tag in ("de-DE", "zh-TW", "zh-Hant-HK"):      # nobody has translated these: English days fit to English words
            self.assertEqual(made(tag, True), (None, "24h"))
        for tag in ("", None, "C", "x", "not a tag"):
            self.assertEqual(made(tag, None), (None, None), "what the computer does not say stays as it is for everybody")

    def test_example_is_valid_and_can_be_built(self):
        chosen = config.load(ROOT / "config.example.json")
        built = pages.build_pages(chosen, icons.pictures(chosen))
        self.assertEqual(sorted(built), ["music", "shortcuts"])

    def test_ids_come_from_names_and_stay_apart(self):
        chosen = config.check({**CONFIG, "shortcuts": {"grid": [{"name": "Mail", "app": "Mail"}, {"name": "mail!", "app": "Other"}], "dock": [{"name": "メール", "app": "X"}]}})
        self.assertEqual([item["id"] for item in chosen["shortcuts"]["grid"] + chosen["shortcuts"]["dock"]], ["mail", "mail-2", "item"])

    def test_further_pages_have_ids_of_their_own(self):
        a, b = {"name": "Mail", "app": "Mail"}, {"name": "Undo", "keys": "ctrl+z"}
        chosen = config.check({**CONFIG, "shortcuts": {"grid": [a], "dock": [a], "more": [{"name": "Editing", "grid": [b, a]}, {"name": "editing!", "dock": [a]}]}})
        self.assertEqual([item["id"] for item in config.tiles(chosen)], ["mail", "mail-2", "undo", "mail-3", "mail-4"])
        self.assertEqual([(page["id"], page["dock"] is None) for page in chosen["shortcuts"]["more"]], [("editing", True), ("editing-2", False)])
        built = pages.build_pages(chosen, icons.pictures(chosen))
        self.assertEqual(sorted(built), ["more-editing", "more-editing-2", "music", "shortcuts"])
        self.assertIn('"id": "mail-2"', built["more-editing"], "without a dock of its own it keeps the first page's")
        self.assertNotIn('"id": "mail-2"', built["more-editing-2"])
        for page, problem in (({"name": "A"}, "more[0] needs at least one"), ({"grid": [a]}, 'more[0] needs a "name"'), ({"name": "A", "grid": [{"name": "B"}]}, "more[0].grid[0] needs one of"),
                              ({"name": "A", "grid": [a] * 13}, "more[0].grid holds at most 12"), ({"name": "A", "grid": [a], "dock": None}, "more[0].dock must be a list")):
            self.refused({"shortcuts": {"grid": [a], "more": [page]}}, problem)
        self.refused({"shortcuts": {"grid": [a], "more": [{"name": "A", "grid": [a]}] * 5}}, "at most 4 pages")

    def test_site_matches_on_its_address(self):
        site = config.check({**CONFIG, "shortcuts": {"grid": [{"name": "A", "url": "https://docs.example.com/u/1/"}]}})["shortcuts"]["grid"][0]
        self.assertEqual((site["match"], site["browser"]), (None, "Example Browser"))

    def test_only_this_mac(self):
        self.refused({"phonebox": "http://192.168.1.4:8765"}, "phonebox")
        self.refused({"phonebox": "http://127.0.0.1:8765@evil.example"}, "phonebox")

    def test_mistakes_are_named(self):
        self.refused({"colour": 1}, "colour: no such setting")
        self.refused({"weekStarts": "friday"}, 'weekStarts must be "auto", "monday", "sunday" or "saturday"')
        self.refused({"music": {"lyric": True}}, "music.lyric: no such setting")
        self.refused({"tasks": {"enabled": "yes"}}, "tasks.enabled must be true or false")
        self.refused({"tasks": {"from": "paper"}}, "tasks.from must be")
        self.refused({"tasks": {"lists": "Home"}}, "tasks.lists must be a list")
        self.refused({"tasks": {"lists": [""]}}, "tasks.lists must be a list of names")
        self.refused({"tasks": {"from": "notes"}}, "tasks.notes must be the full path")
        self.refused({"tasks": {"from": "notes", "notes": "~Notes"}}, "tasks.notes must be the full path")
        self.refused({"tasks": {"from": "notes", "notes": "~/"}}, "not everything you have")
        self.refused({"stopwatch": {"names": "Writing"}}, "stopwatch.names must be a list")
        self.refused({"stopwatch": {"names": ["Writing", ""]}}, "stopwatch.names must be a list of names")
        self.refused({"stopwatch": {"names": [f"Name {i}" for i in range(51)]}}, "stopwatch.names holds at most 50")
        self.refused({"shortcuts": {"grid": [{"name": "A"}]}}, 'shortcuts.grid[0] needs one of "app", "url", "path", "run"')
        self.refused({"shortcuts": {"grid": [{"name": "A", "run": "a", "app": "b"}]}}, "needs one of")
        self.refused({"shortcuts": {"grid": [{"name": "A", "run": "one\ntwo"}]}}, "shortcuts.grid[0].run must be a command in one line")
        self.refused({"shortcuts": {"grid": [{"name": "A", "path": "Projects"}]}}, "shortcuts.grid[0].path must be the full path")
        self.refused({"shortcuts": {"grid": [{"name": "A", "url": "javascript:alert(1)"}]}}, "https://")
        self.refused({"shortcuts": {"grid": [{"name": str(i), "app": "A"} for i in range(13)]}}, "at most 12")
        self.refused({"shortcuts": {}}, "at least one")
        self.refused({"controls": {"hideOutputs": [5]}}, "controls.hideOutputs must be a list")
        for key, value in {"match": 5, "browser": 7, "icon": 5, "glyph": ["x"]}.items():
            self.refused({"shortcuts": {"grid": [{"name": "A", "url": "https://example.com", key: value}]}}, f"grid[0].{key} must be a text")
        self.refused({"standby": {"whenAway": -1}}, "standby.whenAway must be 0 (never) to 600")
        self.refused({"agents": {"clear": 601}}, "agents.clear must be 0 (never) to 600")
        for lengths in ([], [0], [601], ["25"], [True], [5, 10, 15, 20, 25, 30, 35]):
            self.refused({"stopwatch": {"lengths": lengths}}, "stopwatch.lengths must be")
        for goal in (-1, 25, 4.5):
            self.refused({"stopwatch": {"goal": goal}}, "stopwatch.goal must be")
        self.refused({"standby": {"whenAway": 40}}, "standby.darkAfter must be more than standby.whenAway, which is 40")
        self.refused({"live": {"ignore": "dictation"}}, "live.ignore must be a list")
        self.refused({"font": "a'); @import url("}, "font")
        self.refused({"controls": {"screenshot": "file:///etc/passwd"}}, "controls.screenshot")

    def test_what_is_off_leaves_nothing_in_phonebox(self):
        def names(**more):
            chosen = config.check({**CONFIG, **more})
            return {item["id"] for part in ("rules", "shortcuts") for item in settings.wanted(chosen, {})[part]}
        extra = {"dekko-away", "dekko-dark", "dekko-microphone"}
        self.assertLessEqual(extra, names())
        self.assertFalse(extra & names(standby={"whenAway": 0, "darkAfter": 0}, live={"show": False}))
        watch = {f"dekko-stopwatch-{word}" for word in ("start", "pause", "resume", "finish", "undo", "length", "more", "again", "break", "timer", "task", "for-task", "goal", "sound", "line", "tasks", "inbox", "name", "named", "for-name", "new", "for-new", "cancel-new", "forget")}
        self.assertFalse(watch & names())
        self.assertEqual({name for name in names(stopwatch={"enabled": True}) if "stopwatch" in name}, watch)
        self.assertEqual({name for name in names(stopwatch={"enabled": True, "names": ["Writing"]}) if "stopwatch" in name}, watch)

    def test_a_page_goes_where_it_belongs(self):
        """To the left of the one it stands before in Dekko, wherever that was moved to since."""
        def pages(settings_now, *names):
            chosen = config.check({**CONFIG, **{name: {"enabled": True} for name in names if name in ("tasks", "stopwatch")}})
            want = settings.wanted(chosen, {name: "" for name in names})
            return settings.apply(settings_now, want)
        shown = lambda there: [page["id"].removeprefix("dekko-") for page in there["pages"]]
        now = pages({"pages": [{"id": "home"}]}, "shortcuts", "music")
        self.assertEqual(shown(now), ["home", "shortcuts", "music"])
        now = pages(now, "tasks", "shortcuts", "music")
        self.assertEqual(shown(now), ["home", "tasks", "shortcuts", "music"])
        now["pages"].insert(0, now["pages"].pop(1))
        now = pages(now, "stopwatch", "tasks", "shortcuts", "music")
        self.assertEqual(shown(now), ["stopwatch", "tasks", "home", "shortcuts", "music"])
        self.assertEqual(shown(pages(now, "stopwatch", "tasks", "shortcuts", "music")), shown(now))

    def test_keys_are_handed_on_as_phonebox_names_them(self):
        for text, wanted in {"Cmd+Shift+S": "win+shift+s", "ctrl + alt + delete": "ctrl+alt+delete", "⌘+⌥+esc": "win+alt+esc", "f13": "f13", "super+1, Return": "win+1, enter",
                             "cmd+,": "win+comma", "cmd+,, cmd+w": "win+comma, win+w", "ctrl+-": "ctrl+minus", "numpad3": "numpad3", "cmd+command+c": "win+c"}.items():
            self.assertEqual(keys.for_phonebox(text), wanted, text)
        chosen = config.check({**CONFIG, "shortcuts": {"grid": [{"name": "Save", "keys": "ctrl+s"}, {"name": "Notes", "app": "Notes"}]}})
        ours = {item["id"]: item for item in settings.wanted(chosen, {})["shortcuts"]}
        self.assertEqual((ours["dekko-open-save"]["cmd"], ours["dekko-open-save"]["args"]), ("builtin:keys", "ctrl+s"))
        self.assertNotIn("dekko-close-save", ours)      # nothing to close
        self.assertIn("dekko-close-notes", ours)
        drawn = icons.pictures(chosen)["grid"]
        self.assertEqual((drawn[0]["keys"], drawn[0]["glyph"]), (True, "keyboard"))
        self.assertNotIn("ctrl", json.dumps(drawn))      # the phone gets its name and no more
        self.assertNotIn("keys", drawn[1])

    def test_refuses_keys_nobody_can_press(self):
        for text, problem in {"ctrl+foo": "“foo”, which is no key", "ctrl+": "a key is missing", "a+b": "more than one key", "ctrl+s,,": "a key is missing", "f25": "“f25”", "f0": "“f0”",
                              ", ".join(["a"] * 21): "at most 20"}.items():
            self.refused({"shortcuts": {"grid": [{"name": "A", "keys": text}]}}, problem)
        self.refused({"shortcuts": {"grid": [{"name": "A", "keys": ""}]}}, "must be a key combination")
        with mock.patch.object(keys.computer, "NAME", "Mac"):
            for text in ("volumeup", "cmd", "f21"):
                self.assertRaises(ValueError, keys.for_phonebox, text)
        with mock.patch.object(keys.computer, "NAME", "PC"):
            self.assertEqual(keys.for_phonebox("volumeup, win, f24"), "volumeup, win, f24")

    def test_unknown_glyph(self):
        chosen = config.check({**CONFIG, "shortcuts": {"grid": [{"name": "A", "app": "A", "glyph": "nope"}]}})
        with self.assertRaises(config.ConfigError):
            icons.pictures(chosen)

    def test_configuration_page_names_every_setting_and_glyph(self):
        text = (ROOT / "docs/CONFIGURATION.md").read_text(encoding="utf-8")
        for key, value in config.DEFAULTS.items():
            for name in value if isinstance(value, dict) else [key]:
                self.assertIn(f"`{key}.{name}`" if isinstance(value, dict) else f"`{key}`", text)


class Shortcuts(unittest.TestCase):
    def test_every_shortcut_starts_a_known_command(self):
        chosen = json.loads((ROOT / "demo/config.json").read_text())
        chosen = config.check(chosen)
        commands = (ROOT / "mac/helper/main.swift").read_text(encoding="utf-8")
        ours, *before = settings.computer.tap("")      # the program, and what always comes before the word: nothing on the Mac
        before = len(" ".join(before).split())
        chosen["stopwatch"] = {"enabled": True, "names": ["Writing"]}
        for item in settings.wanted(chosen, {"shortcuts": "", "tasks": "", "music": ""})["shortcuts"]:
            self.assertTrue(item["id"].startswith("dekko-"))
            if "dekko_stopwatch" in item.get("args", ""):
                word, *value = item["args"].partition("dekko_stopwatch")[2].removeprefix(".py").split()
                self.assertRegex(stopwatch.__doc__, rf"\b{word}\b")
                self.assertEqual(value, ["{value}"] if "value" in item else [], word)
                if value:      # what PhoneBox lets through, the program takes
                    self.assertTrue(stopwatch.is_said(word, item["value"]["min"]) and stopwatch.is_said(word, item["value"]["max"]), f"{word}: {item['value']}")
            elif item["cmd"] == ours and "dekko_tasks" not in item["args"]:
                self.assertIn(f'case "{item["args"].split()[before]}"', commands)
            else:
                self.assertTrue(item["cmd"].startswith("builtin:") or item["cmd"] == settings.computer.task("")[0], item)


if __name__ == "__main__":
    unittest.main()
