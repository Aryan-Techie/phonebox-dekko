"""./dekko install, status and uninstall as a user runs them, against a fake PhoneBox."""
import base64
import copy
import csv
import json
import os
import platform
import plistlib
import re
import stat
import subprocess
import time
import unittest

from helpers import CONFIG, ROOT, THEIRS, Home
from phonebox import FakePhoneBox

FULL = {**CONFIG, "tasks": {"enabled": True}, "meetings": {"enabled": True}, "recorder": {"enabled": True}}


def without_dekko(settings):
    left = copy.deepcopy(settings)
    for part in ("pages", "shortcuts", "rules"):
        left[part] = [item for item in left[part] if not item["id"].startswith("dekko-")]
    left["pages"][2] = THEIRS["pages"][2]      # its grids: see test_phonebox_grids_leave_dekko_out
    return left


@unittest.skipUnless(platform.system() == "Darwin", "installs for macOS; test_linux.py does it for Linux")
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
        first = json.loads(home.config.read_text())
        self.assertIn(first["clock"], ("12h", "24h"))      # as this Mac has it
        self.assertIn("run ./dekko install again", home.said)
        self.assertEqual(self.box.asked, [])

    def test_installs_and_leaves_the_rest_alone(self):
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertIn("a star helps", home.said)
        now = self.box.settings
        self.assertEqual(without_dekko(now), THEIRS)
        self.assertEqual([page["id"] for page in now["pages"]], ["home", "system", "deck", "dekko-shortcuts", "dekko-music"])
        self.assertEqual([rule["id"] for rule in now["rules"]], ["night", "dekko-locked", "dekko-music", "dekko-away", "dekko-dark"])
        self.assertEqual([place.name for place in home.agents.iterdir()], ["io.github.aryan-techie.dekko.watcher.plist"])
        self.assertIn("bootstrap", home.log.read_text())

    def test_temperatures_have_phoneboxs_unit(self):
        def units():
            self.assertEqual(home.dekko("install"), 0, home.said)
            html = next(page for page in self.box.settings["pages"] if page["id"] == "dekko-shortcuts")["widgets"][0]["options"]["html"]
            return re.findall(r'fahrenheit\W+(true|false)', html)      # Controls, then Standby
        home = self.home(CONFIG)
        self.assertEqual(units(), ["false", "false"])
        self.box.settings["weather"] = {**(self.box.settings.get("weather") or {}), "unit": "fahrenheit"}
        self.assertEqual(units(), ["true", "true"])
        self.box.settings["display"] = {**(self.box.settings.get("display") or {}), "sensorTemperatureUnit": "celsius"}
        self.assertEqual(units(), ["false", "true"])

    def test_nothing_of_phoneboxs_look_frames_a_page(self):
        """Its theme Liquid Glass draws a rim round every card, and a page of Dekko's is one."""
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install"), 0, home.said)
        looks = [(page["appearance"], page["widgets"][0]["appearance"]) for page in self.box.settings["pages"] if page["id"].startswith("dekko-")]
        self.assertEqual(looks, [({"pagePadding": 0, "gap": 0}, {"radius": 0, "padding": 0, "border": False, "shadow": False})] * 2)

    def test_a_page_knows_what_phonebox_may_show_behind_it(self):
        def behind(*more):
            self.assertEqual(home.dekko("install", *more), 0, home.said)
            told = {page["id"]: re.findall(r'"behind": (null|\[[^]]*\])', page["widgets"][0]["options"]["html"].replace('\\"', '"')) for page in self.box.settings["pages"] if page["id"].startswith("dekko-")}
            self.assertTrue(len(told) == 2 and all(len(all_) >= 3 for all_ in told.values()), "each page, and Controls and Standby in it")
            return {one for all_ in told.values() for one in all_}
        home = self.home(CONFIG)
        self.assertEqual(behind(), {"null"}, "pages have a background of their own")
        home.write_config({**CONFIG, "wallpaper": "phonebox"})
        self.assertEqual(behind(), {"[0, 140]"}, "a picture with 45 % black over it")
        self.box.settings["display"]["theme"] = "white"
        self.assertEqual(behind(), {"[115, 255]"}, "and with 45 % white")
        self.assertEqual(behind("--recommended"), {"[0, 140]"}, "Dekko has just made it black")

    def test_phonebox_grids_leave_dekko_out(self):
        home = self.home(CONFIG)
        home.dekko("install")
        every, bare, stack, some = self.box.settings["pages"][2]["widgets"]
        self.assertEqual((every["options"], bare["options"]), ({"columns": 4, "ids": ["terminal"]}, {"ids": ["terminal"]}))
        self.assertEqual(stack["options"]["items"][0]["options"], {"ids": ["terminal"]})
        self.assertEqual(some, THEIRS["pages"][2]["widgets"][3])
        bare["options"]["ids"] = ["terminal", "dekko-lock"]      # the user wants this one there
        home.dekko("install")
        self.assertEqual(bare["options"]["ids"], ["terminal", "dekko-lock"])
        self.box.settings["shortcuts"].insert(1, {"id": "files", "label": "Files", "cmd": "open", "args": "."})      # and made a new one
        self.box.settings["pages"][0]["widgets"].append({"id": "all", "type": "shortcuts"})      # and a second grid that has the same id
        home.dekko("install")
        self.assertEqual(self.box.settings["pages"][2]["widgets"][0]["options"], {"columns": 4, "ids": ["terminal", "files"]})
        self.assertEqual(bare["options"]["ids"], ["terminal", "dekko-lock"])
        home.dekko("uninstall")
        self.assertEqual(self.box.settings["pages"][0]["widgets"][-1], {"id": "all", "type": "shortcuts"})
        every, bare, stack, some = self.box.settings["pages"][2]["widgets"]
        self.assertEqual((every, stack, some), tuple(THEIRS["pages"][2]["widgets"][i] for i in (0, 2, 3)))
        self.assertEqual(bare["options"]["ids"], ["terminal", "dekko-lock"])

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
        self.assertNotIn("a star helps", home.said, "it asks once")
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
        self.assertEqual([page["id"] for page in self.box.settings["pages"]], ["home", "system", "deck", "dekko-shortcuts", "dekko-music", "later"])
        self.assertFalse(self.box.settings["pages"][3]["enabled"], "a page the user switched off came back on")

    def test_further_pages_come_after_the_first_and_go_again(self):
        home = self.home(CONFIG)
        home.dekko("install")
        self.box.settings["pages"].append({"id": "later", "title": "Later"})
        here = lambda: [page["id"] for page in self.box.settings["pages"]]
        def pages(*names):
            more = [{"name": name, "grid": [{"name": name + " it", "app": "Notes"}]} for name in names]
            home.write_config({"phonebox": self.box.address, **CONFIG, "shortcuts": {**CONFIG["shortcuts"], "more": more}})
            self.assertEqual(home.dekko("install"), 0, home.said)
        pages("Two")
        self.assertEqual(here(), ["home", "system", "deck", "dekko-shortcuts", "dekko-more-two", "dekko-music", "later"])
        self.assertEqual(self.box.settings["pages"][4]["title"], "Two")
        self.assertIn("dekko-open-two-it", [item["id"] for item in self.box.settings["shortcuts"]])
        pages("One", "Two", "Three")
        self.assertEqual(here()[3:], ["dekko-shortcuts", "dekko-more-one", "dekko-more-two", "dekko-more-three", "dekko-music", "later"])
        pages()
        self.assertEqual(here(), ["home", "system", "deck", "dekko-shortcuts", "dekko-music", "later"])
        self.assertNotIn("dekko-open-two-it", [item["id"] for item in self.box.settings["shortcuts"]])

    def test_phoneboxs_editor_shows_where_to_change_a_page(self):
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install"), 0, home.said)
        for page in self.box.settings["pages"]:
            if page["id"].startswith("dekko-"):      # there it is one widget, and all one sees is its code
                self.assertRegex(page["widgets"][0]["options"]["html"].splitlines()[0], "^<!-- .*dekko settings.* -->$", page["id"])

    def test_what_the_user_added_stays(self):
        home = self.home(CONFIG)
        home.dekko("install")
        pages = self.box.settings["pages"]
        music = pages.pop()
        music["widgets"][0]["options"]["html"] = "old"
        music["widgets"].append({"id": "clock-2", "type": "clock"})
        pages += [{"id": "between", "title": "Between"}, music, {"id": "dekko-music-2", "title": "A copy"}]
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertEqual([page["id"] for page in self.box.settings["pages"]], ["home", "system", "deck", "dekko-shortcuts", "between", "dekko-music", "dekko-music-2"])
        widgets = self.box.settings["pages"][5]["widgets"]
        self.assertEqual([widget["id"] for widget in widgets], ["dekko-music-page", "clock-2"])
        self.assertNotEqual(widgets[0]["options"]["html"], "old")
        home.dekko("uninstall")
        self.assertEqual([page["id"] for page in self.box.settings["pages"]], ["home", "system", "deck", "between", "dekko-music-2"])

    def test_never_goes_through_a_proxy(self):
        home = self.home(CONFIG)
        nowhere = "http://127.0.0.1:9"
        self.assertEqual(home.dekko("install", http_proxy=nowhere, HTTP_PROXY=nowhere), 0, home.said)

    def test_a_phone_with_its_own_choice_of_pages(self):
        self.box.settings["phones"][0]["pages"] = ["home"]
        home = self.home(CONFIG)
        home.dekko("install")
        self.assertIn("“Desk phone” shows a choice of pages", home.said)
        self.box.settings["phones"][0]["pages"] = ["home", "dekko-music"]
        home.dekko("install")
        self.assertNotIn("choice of pages", home.said)
        home.dekko("uninstall")
        self.assertEqual(self.box.settings["phones"][0]["pages"], ["home"])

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
        self.box.pushed = {"dekko-tasks": {"data": 1}, "dekko-meetings": {"data": 1}, "dekko-running": {"data": []}, "weather": {"data": 1}}
        home.write_config({"phonebox": self.box.address, **CONFIG})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertEqual(sorted(self.box.pushed), ["dekko-running", "weather"], "titles stayed behind in PhoneBox")
        self.assertNotIn("dekko-tasks", [page["id"] for page in self.box.settings["pages"]])
        self.assertFalse((home.share / "Dekko Recorder.app").exists())
        self.assertEqual(len(list(home.agents.iterdir())), 1)

    def test_the_stopwatch(self):
        home = self.home({**CONFIG, "stopwatch": {"enabled": True, "names": ["Writing"]}})
        self.assertEqual(home.dekko("install"), 0, home.said)
        service = plistlib.loads((home.agents / "io.github.aryan-techie.dekko.stopwatch.plist").read_bytes())
        self.assertEqual(service["ProgramArguments"][1:], [str(home.share / "lib/dekko_stopwatch.py"), "watch"])
        self.assertEqual([page["id"] for page in self.box.settings["pages"]], ["home", "system", "deck", "dekko-stopwatch", "dekko-shortcuts", "dekko-music"])
        saves = self.box.saves
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertEqual(self.box.saves, saves)
        self.tap(home, "stopwatch-name", 1)
        self.assertEqual((self.box.pushed["dekko-stopwatch"]["data"]["state"], self.box.pushed["dekko-stopwatch"]["data"]["name"]), ("running", "Writing"))
        self.an_hour_later(home)

        home.write_config({"phonebox": self.box.address, **CONFIG})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertNotIn("dekko-stopwatch", self.box.pushed)
        self.assertFalse([item["id"] for part in ("pages", "shortcuts") for item in self.box.settings[part] if "stopwatch" in item["id"]])
        self.assertEqual([place.name for place in home.agents.iterdir()], ["io.github.aryan-techie.dekko.watcher.plist"])
        times = home.config.with_name("stopwatch.csv")
        worked = lambda: [sum(int(minutes) for *_, minutes, name in csv.reader(times.read_text().splitlines()[1:]) if name == wanted) for wanted in ("Writing", "")]
        self.assertEqual(worked(), [60, 0], "nothing on the phone could finish it any more, and the hour was worked")

        home.write_config({"phonebox": self.box.address, **CONFIG, "stopwatch": {"enabled": True}})
        home.dekko("install")
        self.tap(home, "stopwatch-start", 0)
        self.an_hour_later(home)
        self.assertEqual(home.dekko("uninstall"), 0, home.said)
        self.assertIn("icons, token, backups and the times of the stopwatch are still in", home.said)
        self.assertEqual(worked(), [60, 60])
        home.dekko("install")
        self.assertEqual(home.dekko("uninstall", "--purge"), 0, home.said)
        self.assertIn("backups and the times of the stopwatch.", home.said)
        self.assertFalse(times.exists())

    def tap(self, home, id, value):
        """What PhoneBox starts for a tap."""
        item = next(item for item in self.box.settings["shortcuts"] if item["id"] == "dekko-" + id)
        words = [item["cmd"], *item["args"].replace("{value}", str(value)).split()]
        subprocess.run([word.replace("~", str(home.path), 1) if word.startswith("~/") else word for word in words], env=home.env(), check=True, timeout=30)

    def an_hour_later(self, home):
        """Nobody waits that long: it began an hour ago."""
        file = home.share / "state/stopwatch.json"
        state = json.loads(file.read_text())
        state["session"]["since"] -= 3600
        file.write_text(json.dumps(state))

    def test_reminders_get_an_app_of_their_own_and_need_no_token(self):
        home = self.home({**CONFIG, "tasks": {"enabled": True, "from": "reminders", "lists": ["Home"]}})
        self.assertEqual(home.dekko("install"), 0, home.said)
        program = home.share / "Dekko Reminders.app/Contents/MacOS/dekko-reminders"
        self.assertTrue(program.exists())
        self.assertIn(b"NSRemindersFullAccessUsageDescription", (program.parents[1] / "Info.plist").read_bytes())
        self.assertEqual(plistlib.loads(next(home.agents.glob("*.tasks.plist")).read_bytes())["ProgramArguments"], [str(program)])
        self.assertEqual(json.loads((home.share / "config.json").read_text())["tasks"]["lists"], ["Home"])
        home.write_config({"phonebox": self.box.address, **CONFIG})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertFalse((home.share / "Dekko Reminders.app").exists())

    def test_the_phonebox_of_somebody_else_is_left_alone(self):
        home = self.home(CONFIG)
        self.box.config_path = "/etc/hosts"      # not a file of the one who runs this
        self.assertEqual(home.dekko("install"), 1)
        self.assertIn("belongs to somebody else who is signed in", home.said)
        self.assertEqual((self.box.settings, self.box.saves), (THEIRS, 0))
        self.box.config_path = str(home.config)
        self.assertEqual(home.dekko("install"), 0, home.said)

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

    def test_says_what_keys_need_only_to_who_has_some(self):
        home = self.home(CONFIG)
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertNotIn("Accessibility", home.said)
        home.write_config({**CONFIG, "shortcuts": {"grid": [{"name": "Save", "keys": "cmd+s"}], "dock": []}})
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertIn("Accessibility", home.said)
        saved = {item["id"]: item for item in self.box.settings["shortcuts"]}["dekko-open-save"]
        self.assertEqual((saved["cmd"], saved["args"]), ("builtin:keys", "win+s"))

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

    def test_icons_from_the_folder(self):
        home = self.home(CONFIG)
        folder = home.config.parent / "icons"
        self.assertEqual(home.dekko("icons"), 0, home.said)
        self.assertRegex(home.said, r"Mail +the app's own\n +Reader +its first letter")
        for name in ("reader.icns", "MAIL.png", "Old.png", "notes.txt"):
            (folder / name).write_bytes(b"x")
        self.assertEqual(home.dekko("install"), 0, home.said)
        html = next(page for page in self.box.settings["pages"] if page["id"] == "dekko-shortcuts")["widgets"][0]["options"]["html"]
        for name in ("reader.icns", "MAIL.png"):
            self.assertIn(base64.b64encode(f"icon-of-{folder / name}".encode()).decode(), html)
        self.assertIn("icons/Old.png has the name of no shortcut", home.said)
        self.assertNotIn("notes.txt", home.said)
        home.dekko("icons")
        self.assertRegex(home.said, r"Reader +icons/reader.icns")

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
        self.assertIn(f"What is left is what you got it with: {ROOT}.", home.said.replace("~", os.path.expanduser("~")))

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
        self.assertIn("--without-phonebox", home.said)
        self.assertEqual(home.dekko("uninstall", "--without-phonebox"), 0, home.said)
        self.assertFalse(home.share.exists())
        self.assertEqual(list(home.agents.iterdir()), [])
        self.assertTrue(home.config.exists())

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
        self.assertIn("Connected: no phone, and no browser", home.said)
        now = time.time() * 1000
        self.box.phones = [{"id": "p", "lastSeen": now}, {"id": "q", "lastSeen": now - 60000}]
        self.box.browsers = [{"id": "b", "name": "iPhone", "lastSeen": now}, {"id": "c", "name": "iPad", "lastSeen": now}]
        home.dekko("status")
        self.assertIn("Connected: 1 phone and 2 browsers", home.said)
        self.assertEqual(self.box.saves, before)


if __name__ == "__main__":
    unittest.main()
