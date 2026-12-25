"""Phones in a drawer are old. These checks keep out what a WebView of Chromium 80 does not know, and what costs frames."""
import re
import unittest

from helpers import CONFIG, ROOT

from dekko import config, icons, pages

NEW_CSS = r"(?<![-\w])(inset|aspect-ratio|translate|scale|rotate|accent-color)\s*:|:is\(|:where\(|:has\(|color-mix|@container|@layer|\b\d+d?vh\b(?<=dvh)|oklch"
NEW_JS = r"\?\?=|\|\|=|&&=|\.at\(|\.replaceAll\(|\.replaceChildren\(|structuredClone|Object\.hasOwn|\.findLast|\.toSorted|static \{|#\w+\("
SLOW_CSS = r"backdrop-filter|mask(-image)?\s*:"


def sources(kind):
    return sorted((ROOT / "pages").rglob("*" + kind))


class OldPhones(unittest.TestCase):
    def test_css(self):
        for file in sources(".css"):
            text = re.sub(r"/\*.*?\*/", "", file.read_text(), flags=re.S)
            self.assertIsNone(re.search(NEW_CSS, text), file.name)
            self.assertIsNone(re.search(SLOW_CSS, text), f"{file.name}: masks and live blurs drop frames on old phones")
            for block in re.findall(r"\{([^{}]*)\}", text):
                if re.search(r"(^|[^-])gap\s*:", block) and re.search(r"display\s*:\s*flex", block):
                    self.fail(f"{file.name}: gap in a flex box needs Chromium 84: {block.strip()[:80]}")

    def test_js(self):
        for file in sources(".js"):
            found = re.search(NEW_JS, re.sub(r"//.*", "", file.read_text()))
            self.assertIsNone(found, f"{file.name}: {found and found.group()}")

    def test_animations_move_only_cheap_things(self):
        for file in sources(".css"):
            # three may change size, each for a moment and on a page that stands still: the volume line under a finger, a
            # popup that opens, and the room above a list that was pulled down
            text = "\n".join(line for line in file.read_text().splitlines() if not re.match(r"#track|#popup|\.pull", line))
            for value in re.findall(r"transition\s*:\s*([^;}]+)", text):
                for part in value.split(","):
                    name = part.split()[0]
                    self.assertNotIn(name, {"all", "width", "height", "top", "left", "filter", "box-shadow", "margin"}, f"{file.name}: {value}")


class Build(unittest.TestCase):
    def build(self, **more):
        chosen = config.check({**CONFIG, **more})
        return pages.build_pages(chosen, icons.pictures(chosen))

    def test_names_cannot_break_out(self):
        chosen = {"grid": [{"name": "</script><img src=x onerror=alert(1)>", "app": "A"}]}
        page = self.build(shortcuts=chosen)["shortcuts"]
        self.assertNotIn("<img src=x", page.replace("\\/", "/").split("<script>")[0])
        self.assertEqual(page.count("</script>"), 1)

    def test_no_outside_address_unless_asked_for(self):
        for name, page in self.build().items():
            hosts = set(re.findall(r"https?://([\w.-]+)", page)) - {"www.w3.org"}
            self.assertEqual(hosts, set() if name == "tasks" else {"lrclib.net"}, name)      # Shortcuts has Music in it, for tablets
        self.assertIn("fonts.googleapis.com", self.build(font="Inter")["music"])

    def test_small_enough_to_save_often(self):
        for name, page in self.build().items():
            self.assertLess(len(page), 160_000, name)

    def test_the_other_half_of_a_tablet(self):
        inside = lambda page: set(re.findall(r'"(\w+)": {"css"', page)) or set(re.findall(r'"(\w+)":{"css"', page))
        built = self.build(tasks={"enabled": True})
        self.assertEqual(inside(built["shortcuts"]), {"controls", "standby", "tasks", "music"})
        self.assertEqual(inside(built["music"]), {"tasks"})
        self.assertEqual(inside(self.build()["shortcuts"]), {"controls", "standby", "music"})
        self.assertEqual(inside(self.build()["music"]), set())
        off = self.build(tasks={"enabled": True}, tablet={"beside": "none"})
        self.assertEqual(inside(off["shortcuts"]), {"controls", "standby"})
        self.assertEqual(inside(off["music"]), set())

    def test_tasks_only_when_on(self):
        self.assertNotIn("tasks", self.build())
        self.assertIn("tasks", self.build(tasks={"enabled": True}))


if __name__ == "__main__":
    unittest.main()
