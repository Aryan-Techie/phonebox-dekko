import json
import unittest

from helpers import CONFIG, ROOT

from dekko import config, icons, pages, settings


class Config(unittest.TestCase):
    def refused(self, value, words):
        with self.assertRaises(config.ConfigError) as caught:
            config.check({**CONFIG, **value})
        self.assertIn(words, str(caught.exception))

    def test_example_is_valid_and_can_be_built(self):
        chosen = config.load(ROOT / "config.example.json")
        built = pages.build_pages(chosen, icons.pictures(chosen))
        self.assertEqual(sorted(built), ["music", "shortcuts"])

    def test_ids_come_from_names_and_stay_apart(self):
        chosen = config.check({**CONFIG, "shortcuts": {"grid": [{"name": "Mail", "app": "Mail"}, {"name": "mail!", "app": "Other"}], "dock": [{"name": "メール", "app": "X"}]}})
        self.assertEqual([item["id"] for item in chosen["shortcuts"]["grid"] + chosen["shortcuts"]["dock"]], ["mail", "mail-2", "item"])

    def test_site_matches_on_its_address(self):
        site = config.check({**CONFIG, "shortcuts": {"grid": [{"name": "A", "url": "https://docs.example.com/u/1/"}]}})["shortcuts"]["grid"][0]
        self.assertEqual((site["match"], site["browser"]), (None, "Example Browser"))

    def test_only_this_mac(self):
        self.refused({"phonebox": "http://192.168.1.4:8765"}, "phonebox")
        self.refused({"phonebox": "http://127.0.0.1:8765@evil.example"}, "phonebox")

    def test_mistakes_are_named(self):
        self.refused({"colour": 1}, "colour: no such setting")
        self.refused({"music": {"lyric": True}}, "music.lyric: no such setting")
        self.refused({"tasks": {"enabled": "yes"}}, "tasks.enabled must be true or false")
        self.refused({"tasks": {"from": "paper"}}, "tasks.from must be")
        self.refused({"tasks": {"lists": "Home"}}, "tasks.lists must be a list")
        self.refused({"tasks": {"lists": [""]}}, "tasks.lists must be a list of names")
        self.refused({"tasks": {"from": "notes"}}, "tasks.notes must be the full path")
        self.refused({"tasks": {"from": "notes", "notes": "~Notes"}}, "tasks.notes must be the full path")
        self.refused({"tasks": {"from": "notes", "notes": "~/"}}, "not everything you have")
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
        for item in settings.wanted(chosen, {"shortcuts": "", "tasks": "", "music": ""})["shortcuts"]:
            self.assertTrue(item["id"].startswith("dekko-"))
            if item["cmd"] == ours and "dekko_tasks" not in item["args"]:
                self.assertIn(f'case "{item["args"].split()[before]}"', commands)
            else:
                self.assertTrue(item["cmd"].startswith("builtin:") or item["cmd"] == settings.computer.task("")[0], item)


if __name__ == "__main__":
    unittest.main()
