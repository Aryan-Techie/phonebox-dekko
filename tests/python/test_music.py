"""What the helpers tell the phone about music: whether it plays, whether PhoneBox may turn to Music for it, and since when it is paused."""
import json
import sys
import unittest

from helpers import CONFIG, ROOT

from dekko import config, settings

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper.music import Music  # noqa: E402

CASES = json.loads((ROOT / "tests/fakes/music.json").read_text(encoding="utf-8"))
CASES.pop("about")


class WhatThePhoneHears(unittest.TestCase):
    def test_what_is_said_when(self):
        for name, steps in CASES.items():
            music = Music()
            for second, is_music, plays, tapped, (now, opens, paused) in steps:
                said = music.look(is_music, plays, second, lambda: tapped or 0)      # noqa: B023
                self.assertEqual(said, {"music": now, "open-music": opens, "paused": paused * 1000}, f"{name}, second {second}")

    def test_the_tap_is_asked_for_only_when_music_starts(self):
        music, asked = Music(), []
        for second in range(100, 130, 2):
            music.look(True, second != 110, second, lambda: asked.append(second) or 0)      # noqa: B023
        self.assertEqual(asked, [100, 112])


class Island(unittest.TestCase):
    def wanted(self, **music):
        return settings.wanted(config.check({**CONFIG, "music": music}), {})

    def test_its_tap_has_a_command_of_its_own(self):
        ids = lambda **music: {item["id"] for item in self.wanted(**music)["shortcuts"]}
        self.assertIn("dekko-play-here", ids())
        self.assertNotIn("dekko-play-here", ids(island=False))
        self.assertIn("dekko-play", ids(island=False))

    def test_the_rule_turns_to_music_only_when_the_helper_says_so(self):
        rule = next(item for item in self.wanted()["rules"] if item["id"] == "dekko-music")
        self.assertEqual((rule["match"], rule["page"]), ("dekko-open-music", "dekko-music"))


if __name__ == "__main__":
    unittest.main()
