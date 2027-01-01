"""Phones in a drawer are old. These checks keep out what a WebView of Chromium 80 does not know, and what costs frames."""
import json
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


def our_words():
    """Every text a page shows: say('...') in the scripts, what stands between the tags, and two from the builder."""
    found = {"computer", "your notes"}
    for file in sources(".js"):
        text = file.read_text(encoding="utf-8")
        calls, plain = re.findall(r"\bsay\((.)", text), re.findall(r"\bsay\('([^']+)'[,)]", text)
        assert len(calls) == len(plain), f"{file.name}: say() needs a plain text in single quotes"
        found.update(plain)
    for file in sources(".html"):
        found.update(text for text in re.findall(r">\s*([^<>]*[^<>\s])\s*(?=<)", file.read_text(encoding="utf-8")) if re.search("[A-Za-z]", text))
    return found


class Words(unittest.TestCase):
    def test_every_language_is_complete(self):
        ours = our_words()
        for file in sources(".json"):
            if file.parent.name != "words":
                continue
            said = json.loads(file.read_text(encoding="utf-8"))
            self.assertEqual((ours - set(said), set(said) - ours), (set(), set()), f"{file.name}: missing, and no longer needed")
            for text, there in said.items():
                self.assertTrue(there.strip(), f"{file.name}: {text}")
                self.assertEqual(there.count("{}"), text.count("{}"), f"{file.name}: {text}")
                self.assertIsNone(re.search(r"[<>&|]", there), f"{file.name}: {text}")

    def test_the_language_of_the_dates(self):
        self.assertEqual([pages.words(tag) for tag in ("en-GB", "xx", "english")], [{}, {}, {}])
        self.assertEqual([pages.words(tag)["Today"] for tag in ("pt-BR", "pt-br", "pt", "pt-PT")], ["Hoje"] * 4)
        self.assertEqual([pages.words(tag)["Today"] for tag in ("zh-CN", "zh", "zh-Hans", "zh-SG")], ["\u4eca\u5929"] * 4)
        self.assertEqual([pages.words(tag) for tag in ("zh-TW", "zh-HK", "zh-Hant-TW")], [{}] * 3, "other characters: English until somebody writes them")

    def test_the_day_a_week_starts_with(self):
        """Sunday in America, Saturday in Egypt, Monday in most of Europe; as getDay() counts them. What somebody chose goes first."""
        first = lambda tag, chosen="auto": pages.first_day({"locale": tag, "weekStarts": chosen})      # noqa: E731
        self.assertEqual({tag: first(tag) for tag in ("en-GB", "de", "de-AT", "fr-CA", "en-US", "en-us", "en", "pt-BR", "pt", "zh-CN", "zh-Hant-TW", "ja", "ar-EG", "es-419", "xx")},
                         {"en-GB": 1, "de": 1, "de-AT": 1, "fr-CA": 0, "en-US": 0, "en-us": 0, "en": 0, "pt-BR": 0, "pt": 0, "zh-CN": 1, "zh-Hant-TW": 0, "ja": 0, "ar-EG": 6, "es-419": 1, "xx": 1})
        self.assertEqual([first("en-US", "monday"), first("en-GB", "sunday"), first("de", "saturday")], [1, 0, 6])
        chosen = config.check({**CONFIG, "locale": "en-US", "stopwatch": {"enabled": True}})
        for name, page in pages.build_pages(chosen, icons.pictures(chosen)).items():
            self.assertIn('"firstDay": 0', page, name)
        self.assertIn('"firstDay": 0', pages.build_alone("pt-BR"))

    def test_a_page_in_another_language(self):
        def build(**more):
            chosen = config.check({**CONFIG, "tasks": {"enabled": True}, "agents": {"enabled": True}, **more})
            return pages.build_pages(chosen, icons.pictures(chosen))
        english, brazil, china = build(), build(locale="pt-BR"), build(locale="zh-CN")
        self.assertIn('}, "Overdue")', english["tasks"])
        self.assertIn("<h1>Today</h1>", english["tasks"])
        self.assertIn(': "Clear")', english["tasks"], "what follows a | is never shown")
        self.assertIn('}, "Atrasadas")', brazil["tasks"])
        self.assertIn("<h1>Hoje</h1>", brazil["tasks"])
        self.assertIn("Sa\u00edda de som", brazil["shortcuts"], "also in the pages inside another one")
        self.assertIn("<h1>\u4eca\u5929</h1>", china["tasks"])
        for name, page in [*brazil.items(), *china.items()]:
            self.assertNotRegex(page, r"say\('|Overdue|Do Not Disturb|Nothing playing", name)


class Build(unittest.TestCase):
    def build(self, **more):
        chosen = config.check({**CONFIG, **more})
        return pages.build_pages(chosen, icons.pictures(chosen))

    def test_the_stopwatch_is_only_where_it_is_wanted(self):
        without = self.build()
        self.assertNotIn("stopwatch", without)
        for name, page in without.items():
            self.assertNotIn("ticker", page, name)
        for name, page in self.build(stopwatch={"enabled": True}, tasks={"enabled": True}, agents={"enabled": True}).items():
            self.assertIn("id: 'ticker'", page, name)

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

    def test_standby_by_itself(self):
        """The file on the website, for PhoneBox's Import button: no helper is there, and no other page."""
        for locale, today in {"en": "Today", "pt-BR": "Hoje", "zh-CN": "今天"}.items():
            page = pages.build_alone(locale)
            self.assertIn(f"<span>{today} <b", page, locale)
            self.assertIn('"alone": true', page)
            self.assertEqual(set(re.findall(r"https?://([\w.-]+)", page)) - {"www.w3.org"}, set())
            self.assertEqual(page.count("</script>"), 1)
            self.assertLess(len(page), 70_000)
            for other in ("id=\"grid\"", "const LYRICS", "lrclib"):
                self.assertNotIn(other, page)

    def test_small_enough_to_save_often(self):
        for name, page in self.build().items():
            self.assertLess(len(page), 160_000, name)

    def test_the_other_half_of_a_tablet(self):
        inside = lambda page: set(re.findall(r'"(\w+)": {"css"', page)) or set(re.findall(r'"(\w+)":{"css"', page))
        built = self.build(tasks={"enabled": True})
        self.assertEqual(inside(built["shortcuts"]), {"controls", "standby", "tasks", "music"})
        self.assertEqual(inside(built["music"]), {"controls", "standby", "tasks"})
        self.assertEqual(inside(self.build()["shortcuts"]), {"controls", "standby", "music"})
        self.assertEqual(inside(self.build()["music"]), {"controls", "standby"})
        off = self.build(tasks={"enabled": True}, tablet={"beside": "none"})
        self.assertEqual(inside(off["shortcuts"]), {"controls", "standby"})
        self.assertEqual(inside(off["music"]), {"controls", "standby"})
        self.assertNotIn("SIDES", off["music"], "a phone's page has nothing of a tablet's in it")

    def test_controls_and_standby_are_in_every_page(self):
        built = self.build(tasks={"enabled": True}, agents={"enabled": True}, shortcuts={**CONFIG["shortcuts"], "more": [{"name": "Edit", "grid": [{"name": "Save", "keys": "ctrl+s"}]}]})
        self.assertEqual(set(built), {"shortcuts", "more-edit", "tasks", "music", "agents"})
        for name, page in built.items():
            for layer in ("controls", "standby"):
                self.assertRegex(page, f'"{layer}": ?{{"css"', name)
            self.assertEqual(page.count("\n//----\n"), 2, f"{name}: what it shares with the pages inside it")
            self.assertEqual(page.count("const clamp ="), 1, f"{name}: and that is in it once")

    def test_tasks_only_when_on(self):
        self.assertNotIn("tasks", self.build())
        self.assertIn("tasks", self.build(tasks={"enabled": True}))


if __name__ == "__main__":
    unittest.main()
