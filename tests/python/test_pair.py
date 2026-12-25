"""./dekko pair: an iPhone, an iPad or any other browser, through PhoneBox's own browser panel."""
import copy
import platform
import re
import threading
import time
import unittest

from helpers import CONFIG, THEIRS, Home, until
from phonebox import QR, FakePhoneBox

from dekko import pair


class Pair(unittest.TestCase):
    def setUp(self):
        self.box = FakePhoneBox(copy.deepcopy(THEIRS)).__enter__()
        self.addCleanup(self.box.__exit__)
        self.home = Home(self.box, CONFIG, computer=platform.system())
        self.addCleanup(self.home.close)

    def soon(self, name):
        """A browser uses the code, a moment after it was made."""
        before = self.box.codes

        def use():
            until(lambda: self.box.codes > before, 20)
            time.sleep(.2)
            self.box.browsers = [{"id": "a", "name": "Older", "created": 1}, {"id": "b", "name": name, "created": 2}]
            self.box.claims += 1
        thread = threading.Thread(target=use, daemon=True)
        thread.start()
        self.addCleanup(thread.join)

    def restarts(self):
        return self.box.asked.count(("POST", "/api/restart"))

    def test_it_needs_dekko_first(self):
        self.assertEqual(self.home.dekko("pair", "--yes"), 1)
        self.assertIn("not in PhoneBox yet", self.home.said)
        self.assertNotIn("lan", self.box.settings)

    def test_nothing_opens_without_a_yes(self):
        self.home.dekko("install")
        saves = self.box.saves
        self.assertEqual(self.home.dekko("pair", input="\n"), 1)
        self.assertIn("port 8766", self.home.said)
        self.assertEqual((self.box.saves, self.restarts()), (saves, 0))

    def test_it_opens_waits_and_uninstall_closes_again(self):
        self.home.dekko("install")
        self.soon("Old iPhone")
        self.assertEqual(self.home.dekko("pair", input="y\n"), 0, self.home.said)
        self.assertEqual(self.box.settings["lan"], {"enabled": True, "browserPanel": True})
        self.assertEqual(self.restarts(), 1)
        for words in ("https://192.0.2.4:8766/panel/", "ABCD-EFGH", "E7B7 60CC", "“Old iPhone” is paired"):
            self.assertIn(words, self.home.said)
        self.assertNotIn("\x1b[", self.home.said, "no drawing into a file")
        self.assertIn("try https://192.0.2.5:8766/panel/\n", self.home.said, "an address of Docker's is no help")
        self.assertIn(("POST", "/api/browsers/cancel?attempt=7"), self.box.asked)
        self.home.dekko("install")      # keeps in mind what was there before
        self.soon("iPad")
        self.assertEqual(self.home.dekko("pair"), 0, "it asked again")
        self.assertEqual(self.restarts(), 1)
        self.assertEqual(self.home.dekko("uninstall"), 0, self.home.said)
        self.assertEqual(self.box.settings["lan"], {"enabled": False, "browserPanel": False})
        self.assertEqual((self.restarts(), self.box.in_network), (2, False))

    def test_what_was_open_before_stays_open(self):
        self.box.settings["lan"] = {"enabled": True, "port": 8766, "extraHosts": ["pc.example"]}
        self.box.in_network = True
        self.home.dekko("install")
        self.soon("Old iPhone")
        self.assertEqual(self.home.dekko("pair", "--yes"), 0, self.home.said)
        self.assertEqual(self.box.settings["lan"], {"enabled": True, "port": 8766, "extraHosts": ["pc.example"], "browserPanel": True})
        self.assertEqual(self.restarts(), 0)
        self.home.dekko("uninstall")
        self.assertEqual(self.box.settings["lan"], {"enabled": True, "port": 8766, "extraHosts": ["pc.example"], "browserPanel": False})
        self.assertEqual(self.restarts(), 0)

    def test_a_port_that_another_program_uses(self):
        self.home.dekko("install")
        self.box.port_problem = "port 8766 is in use"
        self.assertEqual(self.home.dekko("pair", "--yes"), 1)
        self.assertIn("cannot use its port in your network: port 8766 is in use", self.home.said)
        self.home.dekko("uninstall")
        self.assertEqual(self.box.settings["lan"], {"enabled": False, "browserPanel": False})

    def test_a_code_that_nobody_used(self):
        self.box.settings["lan"], self.box.in_network, self.box.code_lasts = {"enabled": True, "browserPanel": True}, True, .5
        self.home.dekko("install")
        self.assertEqual(self.home.dekko("pair"), 1)
        self.assertIn("The code has ended", self.home.said)

    def test_the_code_drawn_for_a_terminal(self):
        rows = [re.sub(r"\x1b\[[\d;]*m", "", row) for row in pair.drawn(QR).split("\n")]
        self.assertEqual(rows, ["▀█ ", "  ▀"])
        self.assertEqual(pair.drawn("<svg><circle/></svg>"), "")
        self.assertEqual(pair.drawn(None), "")


if __name__ == "__main__":
    unittest.main()
