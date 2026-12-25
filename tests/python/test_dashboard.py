"""./dekko settings: who may talk to it, and what it writes."""
import base64
import copy
import http.client
import json
import platform
import re
import stat
import subprocess
import sys
import time
import unittest

from helpers import CONFIG, ROOT, THEIRS, Home
from phonebox import FakePhoneBox

PIXEL = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")


class Dashboard(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)

    def start(self, chosen=None):
        home = Home(self.box, chosen, computer=platform.system())
        self.addCleanup(home.close)
        program = subprocess.Popen([sys.executable, "-u", str(ROOT / "dekko"), "settings", "--no-open"], env=home.env(), stdout=subprocess.PIPE, text=True)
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

    def test_keeps_a_picture_and_refuses_other_files(self):
        home = self.start(CONFIG)
        status, answer = self.ask("icon", {"data": base64.b64encode(PIXEL).decode()})
        self.assertEqual(status, 200, answer)
        self.assertTrue(answer["path"].startswith("~/.config/dekko/icons/chosen/"))
        self.assertEqual((home.path / answer["path"][2:]).read_bytes(), PIXEL)
        for data in (base64.b64encode(b"<svg onload=x>").decode(), "not base64!", None):
            self.assertEqual(self.ask("icon", {"data": data})[0], 400)
        self.assertEqual(len(list((home.config.parent / "icons/chosen").iterdir())), 1)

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
