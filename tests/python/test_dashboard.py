"""./dekko settings: who may talk to it, and what it writes."""
import base64
import copy
import http.client
import json
import platform
import re
import stat
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from helpers import CONFIG, ROOT, THEIRS, Home
from phonebox import FakePhoneBox
from releases import Maker

PIXEL = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")


class Dashboard(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)

    def start(self, chosen=None, home=None, root=ROOT, **more):
        if not home:
            home = Home(self.box, chosen, computer=platform.system())
            self.addCleanup(home.close)
        program = subprocess.Popen([sys.executable, "-u", str(root / "dekko"), "settings", "--no-open"], env=home.env(**more), stdout=subprocess.PIPE, text=True)
        self.addCleanup(program.stdout.close)
        self.addCleanup(program.wait)
        self.addCleanup(program.terminate)
        self.address, self.key = re.search(r"http://(\S+)/#(\S+)", program.stdout.readline()).groups()
        return home

    def call(self, method, path, body=None, **headers):
        line = http.client.HTTPConnection(self.address, timeout=30)
        self.addCleanup(line.close)
        line.request(method, path, None if body is None else json.dumps(body), {k.replace("_", "-"): v for k, v in headers.items()})
        answer = line.getresponse()
        return answer, answer.read()

    def ask(self, what, body=None):
        answer, content = self.call("POST", "/api/" + what, body or {}, X_Dekko_Key=self.key)
        return answer.status, json.loads(content)

    def test_only_its_own_page_gets_in(self):
        self.start(CONFIG)
        self.assertTrue(self.address.startswith("127.0.0.1:"))
        self.assertEqual(self.call("GET", "/")[0].status, 200)
        self.assertEqual(self.call("GET", "/", Host="evil.example")[0].status, 403)      # a name that points at this Mac
        for headers in ({}, {"X_Dekko_Key": "guess"}, {"X_Dekko_Key": "é"}, {"X_Dekko_Key": self.key, "Origin": "https://evil.example"},
                        {"X_Dekko_Key": self.key, "Host": "evil.example"}):
            with self.subTest(headers=headers):
                answer, content = self.call("POST", "/api/state", {}, **headers)
                self.assertEqual(answer.status, 403)
                self.assertNotIn(b"private.example.com", content)
        for path in ("/../config.json", "/dashboard.py", "/preview/", "/preview/guess", "/api/state"):
            self.assertEqual(self.call("GET", path)[0].status, 404, path)
        self.assertNotIn(self.key.encode(), self.call("GET", "/")[1])

    def test_who_is_refused_hears_why(self):
        """Also with a lot to say: an answer that comes while somebody still sends gets lost when the line closes."""
        self.start(CONFIG)
        much = {"picture": "x" * 6_000_000}
        self.assertEqual(self.call("POST", "/api/state", much, X_Dekko_Key="from an earlier start")[0].status, 403)
        self.assertEqual(self.call("POST", "/api/nothing", much, X_Dekko_Key=self.key)[0].status, 404)
        self.assertEqual(self.call("POST", "/api/icon", {"picture": "x" * 13_000_000}, X_Dekko_Key=self.key)[0].status, 413)

    def test_a_first_start_offers_only_what_this_mac_has(self):
        home = self.start()
        status, state = self.ask("state")
        self.assertEqual(status, 200)
        self.assertFalse(state["installed"])
        names = {app["name"] for app in state["apps"]}
        self.assertTrue(all(item["app"] in names for part in state["config"]["shortcuts"].values() for item in part))
        self.assertFalse(home.config.exists())      # nothing is written before Apply

    def test_a_browser_gets_its_code(self):
        home = self.start(CONFIG)
        home.dekko("install")
        self.assertEqual(self.ask("state")[1]["connected"], {"phone": 0, "browser": 0})
        status, offer = self.ask("pair")
        self.assertEqual((status, offer["enabled"], offer["port"]), (200, False, 8766))
        self.assertNotIn("lan", self.box.settings)      # only a yes opens it
        status, offer = self.ask("pair", {"turnOn": True})
        self.assertEqual((status, offer["enabled"], offer["code"]), (200, True, "ABCD-EFGH"))
        self.assertEqual(self.box.settings["lan"], {"enabled": True, "browserPanel": True})
        self.assertFalse(self.ask("paired", {"claims": offer["claims"]})[1]["paired"])
        self.box.claims, self.box.browsers = 1, [{"id": "b", "name": "iPhone", "created": 5, "lastSeen": time.time() * 1000}]
        self.assertEqual(self.ask("paired", {"claims": offer["claims"]})[1], {"paired": True, "name": "iPhone"})
        self.assertEqual(self.ask("here")[1]["connected"], {"phone": 0, "browser": 1})
        self.assertEqual(self.ask("cancel", {"attempt": offer["attempt"]})[0], 200)
        self.box.server.shutdown()
        self.box.server.server_close()
        self.assertIsNone(self.ask("here")[1]["connected"])
        status, answer = self.ask("pair")
        self.assertEqual(status, 400)
        self.assertIn("does not answer", answer["error"])

    def test_a_phone_on_the_cable_is_trusted_only_by_a_click(self):
        self.start(CONFIG)
        self.assertEqual(self.ask("here")[1]["cable"], {"allow": False, "trust": [], "app": False})
        self.box.cable = {"unauthorized": ["R58"], "untrusted": [{"serial": "ZY 22/x", "name": None, "model": "moto g"}, {"serial": "R58", "name": "Kitchen", "model": "SM-A40"}], "appMissing": ["R58"]}
        waits = {"allow": True, "trust": [{"serial": "ZY 22/x", "name": "moto g"}, {"serial": "R58", "name": "Kitchen"}], "app": True}
        self.assertEqual((self.ask("here")[1]["cable"], self.ask("state")[1]["cable"]), (waits, waits))
        self.assertNotIn("trustedUsbSerials", self.box.settings)
        self.assertEqual(self.ask("trust", {"serial": "ZY 22/x"})[0], 200)
        self.assertEqual((self.box.settings["trustedUsbSerials"], self.ask("here")[1]["cable"]["trust"]), (["ZY 22/x"], [{"serial": "R58", "name": "Kitchen"}]))
        status, answer = self.ask("trust", {"serial": "ZY 22/x"})      # pulled out in the meantime
        self.assertEqual((status, answer["error"]), (400, "This phone is not on the cable any more. Plug it in again."))
        self.box.server.shutdown()
        self.box.server.server_close()
        self.assertIsNone(self.ask("here")[1]["cable"])

    def test_what_an_agent_asks_comes_to_the_phone_after_a_click(self):
        home = self.start(CONFIG)
        home.dekko("install")
        self.box.hooks["codex"] = True      # that was somebody else, before Dekko
        self.assertEqual(self.ask("answers"), (200, {"claude": False, "codex": True}))
        self.assertEqual(self.box.hooks, {"claude": False, "codex": True})      # looking changes nothing
        saves = self.box.saves
        self.assertEqual(self.ask("answers", {"agent": "claude", "on": True}), (200, {"claude": True, "codex": True}))
        self.assertEqual((self.box.hooks["claude"], self.box.saves), (True, saves))
        for wrong in ({"agent": "../settings", "on": True}, {"agent": "claude", "on": "yes"}):
            self.assertEqual(self.ask("answers", wrong)[0], 400, wrong)
        self.box.hook_problem = "settings.json is not valid JSON"
        self.assertIn("settings.json is not valid JSON", self.ask("answers", {"agent": "claude", "on": False})[1]["error"])
        self.box.hook_problem = None
        self.assertEqual(home.dekko("install"), 0, home.said)
        self.assertEqual(home.dekko("uninstall", "--dry-run"), 0, home.said)
        self.assertIn("hook out of Claude Code. What", home.said)
        self.assertTrue(self.box.hooks["claude"])
        self.assertEqual(home.dekko("uninstall"), 0, home.said)
        self.assertEqual(self.box.hooks, {"claude": False, "codex": True})      # only what came through Dekko goes with it

    def test_a_hook_that_cannot_go_keeps_nothing_of_dekko_here(self):
        home = self.start(CONFIG)
        home.dekko("install")
        self.ask("answers", {"agent": "claude", "on": True})
        self.box.hook_problem = "settings.json is not valid JSON"
        self.assertEqual(home.dekko("uninstall"), 0, home.said)
        self.assertIn("still there: PhoneBox refused (400): settings.json is not valid JSON", home.said)
        self.assertFalse(home.share.exists())

    def test_phoneboxs_own_switch_for_it_goes_on_with_it(self):
        home = self.start(CONFIG)
        self.box.hooks["claude"], self.box.settings["claude"] = True, {"phoneApprovals": False, "timeoutSec": 40}
        self.assertEqual(self.ask("answers")[1], {"claude": False, "codex": False})      # the hook is there, and nothing would come
        self.assertEqual(self.ask("answers", {"agent": "claude", "on": True})[1], {"claude": True, "codex": False})
        self.assertEqual(self.box.settings["claude"], {"phoneApprovals": True, "timeoutSec": 40})
        self.assertFalse((home.share / "state/install.json").exists())      # nobody is told that Dekko is installed
        self.assertEqual(self.ask("answers", {"agent": "claude", "on": False})[1], {"claude": False, "codex": False})
        self.assertFalse(self.box.hooks["claude"])

    def test_a_phonebox_nobody_tried_yet_is_asked_about_and_not_refused(self):
        """PhoneBox brings new versions by itself. Who is new would stand before a word for the terminal."""
        self.box.version = "0.14.0"
        self.start(CONFIG)
        _, state = self.ask("state")
        status, answer = self.ask("apply", {"config": state["config"], "stamp": state["stamp"]})
        self.assertEqual((status, answer["installed"], answer["untested"]), (200, False, "0.14.0"))
        self.assertNotIn("--untested", answer["problem"])
        self.assertNotIn("dekko-", json.dumps(self.box.settings), "nothing went in without the yes")
        _, answer = self.ask("apply", {"config": state["config"], "stamp": answer["stamp"], "untested": True})
        self.assertEqual((answer["problem"], answer["installed"], answer["untested"]), (None, True, None))
        _, answer = self.ask("apply", {"config": state["config"], "stamp": answer["stamp"]})
        self.assertIsNone(answer["problem"], "one yes is enough for this version")

    def test_apply_saves_installs_and_keeps_the_old_file(self):
        home = self.start(CONFIG)
        before = home.config.read_text()
        _, state = self.ask("state")
        chosen = state["config"]
        chosen["clock"] = "24h"
        status, answer = self.ask("apply", {"config": chosen, "stamp": state["stamp"]})
        self.assertEqual((status, answer["problem"], answer["installed"]), (200, None, True))
        self.assertEqual(json.loads(home.config.read_text()), chosen)
        self.assertEqual((home.config.parent / "config.before.json").read_text(), before)
        self.assertIn("dekko-shortcuts", [page["id"] for page in self.box.settings["pages"]])
        # the page's own second Apply works, one that has not seen the last change does not
        self.assertEqual(self.ask("apply", {"config": chosen, "stamp": answer["stamp"]})[0], 200)
        status, answer = self.ask("apply", {"config": CONFIG, "stamp": state["stamp"]})
        self.assertEqual(status, 400)
        self.assertIn("changed by something else", answer["error"])
        self.assertEqual(json.loads(home.config.read_text()), chosen)

    def test_phonebox_display_changes_only_when_asked(self):
        self.start(CONFIG)
        _, state = self.ask("state")
        _, answer = self.ask("apply", {"config": state["config"], "stamp": state["stamp"]})
        self.assertEqual(self.box.settings["display"], THEIRS["display"])
        self.assertIsNone(self.ask("apply", {"config": state["config"], "stamp": answer["stamp"], "recommended": True})[1]["problem"])
        self.assertEqual(self.box.settings["display"]["homePage"], "dekko-shortcuts")

    def test_a_mistake_is_named_and_nothing_is_written(self):
        home = self.start(CONFIG)
        before = home.config.read_text()
        _, state = self.ask("state")
        wrong = {**state["config"], "clock": "13h"}
        for what in ("preview", "apply"):
            status, answer = self.ask(what, {"config": wrong, "stamp": state["stamp"]})
            self.assertEqual(status, 400)
            self.assertIn("clock", answer["error"])
        self.assertEqual(home.config.read_text(), before)
        self.assertEqual(self.ask("apply", {})[0], 400)

    def test_the_preview_shows_the_settings_and_calls_nobody(self):
        self.start(CONFIG)
        _, state = self.ask("state")
        state["config"]["shortcuts"]["grid"][1]["name"] = "</script>__PAGES__"
        status, answer = self.ask("preview", {"config": state["config"]})
        self.assertEqual((status, answer["tasks"], answer["pictures"]["grid"][1]["letter"]), (200, False, "<"))
        page, content = self.call("GET", "/preview/" + answer["page"])
        self.assertIn("default-src 'none'", page.headers["Content-Security-Policy"])
        self.assertNotIn(b"</script>__PAGES__", content)
        self.assertNotIn(b"private.example.com", content)
        self.assertEqual(self.box.settings, THEIRS)

    def test_the_preview_shows_the_pictures_phonebox_has_behind_the_pages(self):
        def shown(**chosen):
            status, answer = self.ask("preview", {"config": {**state["config"], **chosen}})
            self.assertEqual(status, 200, answer)
            return json.loads(re.search(r"^const BEHIND = (.*);   //", self.call("GET", "/preview/" + answer["page"])[1].decode(), re.M)[1])
        asked = lambda: [path for _, path in self.box.asked if path.startswith(("/api/config", "/api/wallpaper", "/api/photos"))]
        picture = lambda kind, data: f"data:image/{kind};base64,{base64.b64encode(data).decode()}"
        page = lambda name, **photo: {"id": "dekko-" + name, "title": name.title(), "enabled": True, "widgets": [], "photoBg": {"enabled": True, **photo}}
        self.box.settings["pages"] += [page("shortcuts", source="image", dim=30, cropX=20), page("music", source="photos", position="top"), page("tasks", source="image"), page("agents", source="image", enabled=False)]
        self.box.papers, self.box.photos = {"dekko-shortcuts": PIXEL, "dekko-agents": PIXEL + b"2", "home": PIXEL + b"3"}, [b"first", b"second"]
        self.start(CONFIG)
        _, state = self.ask("state")
        behind = lambda what="state": self.ask(what)[1]["behind"]
        self.assertEqual((state["behind"]["all"], state["behind"]["pages"]), (False, ["Shortcuts", "Music"]), "Tasks has none yet, and Agents is off")
        self.assertEqual(behind("here"), state["behind"], "the same as long as nobody changes it")
        self.box.asked.clear()
        self.assertIsNone(shown())
        self.assertEqual(asked(), [], "nobody wants to see them")

        self.assertEqual(shown(wallpaper="phonebox"), {"theme": "warm", "pictures": {
            "shortcuts": {"picture": picture("png", PIXEL), "dim": 30, "place": "20% 50%"}, "music": {"picture": picture("jpeg", b"first"), "dim": 45, "place": "50% 0%"}}})
        self.box.papers[""] = PIXEL + b"1"
        self.box.settings["display"].update(theme="white", wallpaper={"dim": 0, "cropY": 100})
        self.box.asked.clear()
        now = shown(wallpaper="phonebox")
        self.assertEqual((now["theme"], now["pictures"][""]), ("white", {"picture": picture("png", PIXEL + b"1"), "dim": 60, "place": "50% 100%"}), "with this theme PhoneBox lays 60 % over it at least")
        self.assertEqual(sorted(asked()), ["/api/config", "/api/photos", f"/api/wallpaper?v={len(PIXEL) + 1}"], "and each picture is fetched once")
        self.assertTrue(behind()["all"])
        self.assertNotEqual(behind("here")["mark"], state["behind"]["mark"], "the page notices that")
        self.box.papers["dekko-tasks"] = None
        self.assertEqual(sorted(shown(wallpaper="phonebox")["pictures"]), ["", "music", "shortcuts"], "one that does not come takes no other away")

        self.box.__exit__()      # PhoneBox ends
        self.assertEqual(shown(wallpaper="phonebox"), {"theme": None, "pictures": {}})
        self.assertEqual((behind(), behind("here")), (None, None))

    def test_keeps_a_picture_and_refuses_other_files(self):
        home = self.start(CONFIG)
        status, answer = self.ask("icon", {"data": base64.b64encode(PIXEL).decode()})
        self.assertEqual(status, 200, answer)
        self.assertTrue(answer["path"].startswith("~/.config/dekko/icons/chosen/"))
        self.assertEqual((home.path / answer["path"][2:]).read_bytes(), PIXEL)
        for data in (base64.b64encode(b"<svg onload=x>").decode(), "not base64!", None):
            self.assertEqual(self.ask("icon", {"data": data})[0], 400)
        self.assertEqual(len(list((home.config.parent / "icons/chosen").iterdir())), 1)

    def test_looks_for_a_new_version_only_when_it_may(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        folder, asked, maker = Path(folder.name), [], Maker()

        class GitHub(SimpleHTTPRequestHandler):
            def __init__(self, *words):
                super().__init__(*words, directory=str(folder / "releases"))

            def do_GET(self):
                asked.append((self.path, dict(self.headers)))
                super().do_GET()

            def log_message(self, *_):
                pass
        github = ThreadingHTTPServer(("127.0.0.1", 0), GitHub)
        threading.Thread(target=github.serve_forever, daemon=True).start()
        self.addCleanup(github.server_close)
        self.addCleanup(github.shutdown)
        maker.publish(folder / "releases", "99.0.0")
        ours = folder / "dekko"
        shutil.copytree(ROOT, ours, ignore=shutil.ignore_patterns(".git", "node_modules", "build", "media", "site", "tests", "__pycache__"))
        (ours / "src/dekko/release.pub").write_text(maker.line)
        where = {"root": ours, "DEKKO_RELEASES": f"http://127.0.0.1:{github.server_port}"}

        home = self.start(CONFIG, **where)
        self.assertEqual(self.ask("look"), (200, {"newer": None, "problem": None}))
        self.assertEqual(asked, [], "it is off, so nobody is asked")
        found = {"version": "99.0.0", "date": "2099-01-01", "news": "## 99.0.0 (2099-01-01)\n\n- Something new"}
        self.assertEqual(self.ask("look", {"now": True}), (200, {"newer": found, "problem": None}))
        self.assertEqual([path for path, _ in asked], ["/latest/download/release.json", "/latest/download/release.json.sig"])
        self.assertLessEqual({name.lower() for _, headers in asked for name in headers}, {"accept-encoding", "host", "user-agent", "connection"})
        self.assertEqual({headers["User-Agent"] for _, headers in asked}, {"Dekko"}, "no version of anything")
        self.assertEqual(self.ask("look")[1]["newer"], found, "what it knows it says again, without asking")
        self.assertEqual(len(asked), 2)

        state = home.share / "state/updates.json"
        state.write_text(json.dumps({**json.loads(state.read_text()), "skip": "99.0.0"}))      # somebody went back from it
        self.assertEqual(self.ask("look")[1]["newer"], None, "who went back is left in peace")
        self.assertEqual(self.ask("look", {"now": True})[1]["newer"], found, "but who asks is told")
        state.write_text(json.dumps({**json.loads(state.read_text()), "skip": None}))
        del asked[2:]

        home.write_config({"phonebox": self.box.address, **CONFIG, "updates": {"check": True}})
        self.start(home=home, **where)
        self.ask("look")
        self.assertEqual(len(asked), 2, "not twice a day")
        state.write_text(json.dumps({**json.loads(state.read_text()), "checked": time.time() - 90000}))
        self.ask("look")
        self.ask("look")
        self.assertEqual(len(asked), 4)
        (folder / "releases/latest/download/release.json").write_text('{"news": "bad"}')
        self.assertIn("not signed with Dekko's key", self.ask("look", {"now": True})[1]["problem"])

        status, answer = self.ask("update", {"version": "99.0.0"})      # this folder is no installation: it says so and changes nothing
        self.assertEqual((status, answer["done"]), (200, False))
        self.assertIn("Nothing was changed", answer["said"])
        (ours / "src/dekko/__init__.py").write_text('__version__ = "99.0.0"\n')
        for what, body in (("apply", {"config": {"phonebox": self.box.address, **CONFIG}, "stamp": self.ask("state")[1]["stamp"]}), ("update", {"version": "99.0.0"})):
            status, answer = self.ask(what, body)
            self.assertEqual(status, 400)
            self.assertIn("Dekko was updated while this page was open", answer["error"])

    def test_the_token_goes_to_its_file_only(self):
        home = self.start(CONFIG)
        self.assertEqual(self.ask("token", {"token": " "})[0], 400)
        self.assertEqual(self.ask("token", {"token": " a-token \n"}), (200, {}))
        path = home.config.parent / "todoist-token"
        self.assertEqual((path.read_text(), stat.S_IMODE(path.stat().st_mode)), ("a-token\n", 0o600))
        _, state = self.ask("state")
        self.assertTrue(state["token"])
        self.assertNotIn("a-token", json.dumps(state))


if __name__ == "__main__":
    unittest.main()
