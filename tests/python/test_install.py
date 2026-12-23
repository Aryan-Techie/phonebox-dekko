"""./dekko install, status and uninstall as a user runs them, against a fake PhoneBox."""
import copy
import json
import plistlib
import stat
import unittest

from helpers import CONFIG, THEIRS, Home
from phonebox import FakePhoneBox

FULL = {**CONFIG, "tasks": {"enabled": True}, "meetings": {"enabled": True}, "recorder": {"enabled": True}}


def without_dekko(settings):
    left = copy.deepcopy(settings)
    for part in ("pages", "shortcuts", "rules"):
        left[part] = [item for item in left[part] if not item["id"].startswith("dekko-")]
    return left


class Install(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)

    def home(self, *args, **more):
        home = Home(self.box, *args, **more)
        self.addCleanup(home.close)
        return home

    def test_first_run_makes_a_config_and_stops(self):
        home = self.home()
        self.assertEqual(home.dekko("install"), 0)
        self.assertTrue(home.config.exists())
        self.assertIn("run ./dekko install again", home.said)
        self.assertEqual(self.box.asked, [])

    def test_installs_and_leaves_the_rest_alone(self):
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install"), 0, home.said)
        now = self.box.settings
        self.assertEqual(without_dekko(now), THEIRS)
        self.assertEqual([page["id"] for page in now["pages"]], ["home", "system", "dekko-shortcuts", "dekko-music"])
        self.assertEqual([rule["id"] for rule in now["rules"]], ["night", "dekko-locked", "dekko-music"])
        self.assertEqual([place.name for place in home.agents.iterdir()], ["io.github.aryan-techie.dekko.watcher.plist"])
        self.assertIn("bootstrap", home.log.read_text())

    def test_no_address_or_home_path_reaches_phonebox_outside_a_page(self):
        home = self.home(CONFIG)
        home.dekko("install")
        everything = json.dumps(self.box.settings)
        self.assertNotIn("private.example.com", everything)
        self.assertNotIn(str(home.path), everything)

    def test_second_run_changes_nothing(self):
        home = self.home(CONFIG)
        home.dekko("install")
        # PhoneBox adds fields of its own to what it saves
        for page in self.box.settings["pages"]:
            page["addedByPhoneBox"] = True
        first, compiled = copy.deepcopy(self.box.settings), home.log.read_text().count("swiftc")
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertIn("nothing to change", home.said)
        self.assertEqual(self.box.saves, 1)
        self.assertEqual(self.box.settings, first)
        self.assertEqual(home.log.read_text().count("swiftc"), compiled, "an unchanged tool was built again")
        self.assertEqual(len(list((home.config.parent / "backups").iterdir())), 1)

    def test_a_change_updates_in_place(self):
        home = self.home(CONFIG)
        home.dekko("install")
        self.box.settings["pages"].append({"id": "later", "title": "Later"})
        self.box.settings["pages"][3]["enabled"] = False      # the user switched Music off
        chosen = copy.deepcopy(CONFIG)
        chosen["shortcuts"]["grid"][0] = {"name": "Notes", "app": "Notes"}
        home.write_config({"phonebox": self.box.address, **chosen})
        self.assertEqual(home.dekko("install"), 0, home.said)
        ids = [item["id"] for item in self.box.settings["shortcuts"]]
        self.assertIn("dekko-open-notes", ids)
        self.assertNotIn("dekko-open-mail", ids)
        self.assertEqual([page["id"] for page in self.box.settings["pages"]], ["home", "system", "dekko-shortcuts", "dekko-music", "later"])
        self.assertFalse(self.box.settings["pages"][3]["enabled"], "a page the user switched off came back on")

    def test_everything_on(self):
        home = self.home(FULL, token=True)
        self.assertEqual(home.dekko("install"), 0, home.said)
        agents = {place.stem.rsplit(".", 1)[1]: plistlib.loads(place.read_bytes()) for place in home.agents.iterdir()}
        self.assertEqual(sorted(agents), ["meetings", "tasks", "watcher"])
        self.assertEqual(agents["tasks"]["ProgramArguments"][1:], [str(home.share / "lib/dekko_tasks.py"), "watch"])
        for app in ("Dekko Meetings", "Dekko Recorder"):
            self.assertTrue((home.share / f"{app}.app/Contents/Info.plist").exists())
        ids = [item["id"] for item in self.box.settings["shortcuts"]]
        for wanted in ("dekko-record", "dekko-join", "dekko-task-done", "dekko-task-next-week"):
            self.assertIn(wanted, ids)
        self.assertEqual(len(ids), len(set(ids)))

    def test_optional_parts_go_when_switched_off(self):
        home = self.home(FULL, token=True)
        home.dekko("install")
        home.write_config({"phonebox": self.box.address, **CONFIG})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertNotIn("dekko-tasks", [page["id"] for page in self.box.settings["pages"]])
        self.assertFalse((home.share / "Dekko Recorder.app").exists())
        self.assertEqual(len(list(home.agents.iterdir())), 1)

    def test_conflict_saves_nothing(self):
        home = self.home(CONFIG)

        def someone_else():
            self.box.revision += 1
        self.box.on_read = someone_else
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("Nothing was saved", home.said)
        self.assertEqual(self.box.settings, THEIRS)
        self.assertFalse(home.agents.exists())

    def test_refuses_an_untested_phonebox(self):
        self.box.version = "0.14.0"
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("--untested", home.said)
        self.assertEqual(self.box.settings, THEIRS)
        self.assertEqual(home.dekko("install", "--untested"), 0, home.said)

    def test_dry_run_changes_nothing(self):
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install", "--dry-run"), 0, home.said)
        self.assertIn("shortcuts:", home.said)
        self.assertEqual(self.box.saves, 0)
        self.assertFalse(home.share.exists())
        self.assertFalse(home.agents.exists())

    def test_says_what_is_missing(self):
        home = self.home(FULL)
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("./dekko token", home.said)
        home = self.home({**CONFIG, "colour": "red"})
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("no such setting", home.said)

    def test_a_failed_build_changes_nothing(self):
        home = self.home(CONFIG)
        home.broken.write_text("")
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("made to fail", home.said)
        self.assertEqual(self.box.saves, 0)

    def test_phonebox_not_running(self):
        home = self.home({**CONFIG, "phonebox": "http://127.0.0.1:9"})
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("Is it running?", home.said)

    def test_missing_app_gets_a_tile(self):
        home = self.home({**CONFIG, "shortcuts": {"grid": [{"name": "Gone", "app": "No Such App"}]}})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertIn("no app called “No Such App”", home.said)

    def test_files_are_private(self):
        home = self.home(CONFIG)
        home.dekko("install")
        for place in [home.share / "config.json", *(home.config.parent / "backups").iterdir()]:
            self.assertEqual(stat.S_IMODE(place.stat().st_mode), 0o600, place)


class Uninstall(Install):
    # the tests above run once, there
    for name in [name for name in dir(Install) if name.startswith("test_")]:
        locals()[name] = None
    del name

    def test_leaves_phonebox_as_it_was(self):
        home = self.home(FULL, token=True)
        self.assertEqual(home.dekko("install", "--recommended"), 0, home.said)
        self.assertEqual(self.box.settings["display"]["homePage"], "dekko-shortcuts")
        self.assertEqual(self.box.settings["display"]["accent"], "#0A84FF")
        self.box.pushed = {"dekko-running": {"data": []}, "weather": {"data": 1}}
        self.assertEqual(home.dekko("uninstall"), 0, home.said)
        for key in self.box.settings["display"].keys() - THEIRS["display"].keys():      # values that were not set at all before
            self.assertIsNone(self.box.settings["display"].pop(key))
        self.assertEqual(self.box.settings, THEIRS)
        self.assertEqual(list(self.box.pushed), ["weather"])
        self.assertFalse(home.share.exists())
        self.assertEqual(list(home.agents.iterdir()), [])
        self.assertTrue(home.config.exists())
        self.assertIn("bootout", home.log.read_text())

    def test_recommended_twice_still_restores_the_first_values(self):
        home = self.home(CONFIG)
        home.dekko("install", "--recommended")
        home.dekko("install", "--recommended")
        self.box.settings["display"]["pageBar"] = "top"      # changed by the user since: stays
        home.dekko("uninstall")
        self.assertEqual(self.box.settings["display"]["theme"], "warm")
        self.assertEqual(self.box.settings["display"]["homePage"], "home")
        self.assertEqual(self.box.settings["display"]["pageBar"], "top")

    def test_home_page_on_a_dekko_page_is_taken_back(self):
        home = self.home(CONFIG)
        home.dekko("install")
        self.box.settings["phones"][0]["homePage"] = "dekko-music"
        home.dekko("uninstall")
        self.assertIsNone(self.box.settings["phones"][0]["homePage"])

    def test_twice(self):
        home = self.home(CONFIG)
        home.dekko("install")
        home.dekko("uninstall")
        saves = self.box.saves
        self.assertEqual(home.dekko("uninstall"), 0, home.said)
        self.assertIn("nothing to remove", home.said)
        self.assertEqual(self.box.saves, saves)

    def test_purge(self):
        home = self.home(CONFIG)
        home.dekko("install")
        self.assertEqual(home.dekko("uninstall", "--purge"), 0, home.said)
        self.assertFalse(home.config.parent.exists())

    def test_keeps_everything_when_phonebox_is_off(self):
        home = self.home(CONFIG)
        home.dekko("install")
        home.write_config({"phonebox": "http://127.0.0.1:9", **CONFIG})
        (home.share / "config.json").write_text(json.dumps({"phonebox": "http://127.0.0.1:9"}))
        self.assertEqual(home.dekko("uninstall"), 1)
        self.assertTrue(home.share.exists())

    def test_status_changes_nothing(self):
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("status"), 0, home.said)
        self.assertIn("not installed", home.said)
        home.dekko("install")
        home.running.write_text("")
        before = self.box.saves
        self.assertEqual(home.dekko("status"), 0, home.said)
        self.assertIn("Watcher: running", home.said)
        self.assertIn("2 pages", home.said)
        self.assertEqual(self.box.saves, before)


if __name__ == "__main__":
    unittest.main()
