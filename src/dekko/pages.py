"""Turns the sources in pages/ into one HTML text per PhoneBox page.

A page is plain files put together in order: styles, markup, then one script function that holds the settings, the
shared runtime and the page's own code. There is no build step beyond that, so what runs on the phone reads like the
source.
"""
import json
import re
from pathlib import Path

from .computer import computer

PAGES_DIR = Path(__file__).resolve().parents[2] / "pages"
WORDS_DIR = PAGES_DIR / "words"      # one file for each language beside English: {our text: how it is said there}
MORE = "more-"      # how the names of further pages of tiles begin
SYSTEM_FONT = '-apple-system, "SF Pro Text", Roboto, system-ui, sans-serif'

# what every page starts with. The pages inside another one get it once for all of them
BASE_STYLES = ["shared/base.css"]
BASE_SCRIPTS = ["shared/glyphs.js", "shared/base.js", "shared/theme.js", "shared/press.js"]
SEAM = "//----"      # stands before and after these, for inside.js
# and what every page has around it: popups, the island with the song and the red light, hotkeys, and Controls and Standby above and below
AROUND_STYLES = ["shared/layers.css", "shared/popups.css", "shared/island.css", "shared/live.css"]
AROUND_SCRIPTS = ["shared/agents.js", "shared/popups.js", "shared/island.js", "shared/live.js", "shared/hotkeys.js", "shared/swipe.js", "shared/inside.js", "shared/layers.js"]

# page -> its styles, its markup, its scripts, in order
PARTS = {
    "shortcuts": (
        ["shared/base.css", "shortcuts/page.css", "shared/beside.css", *AROUND_STYLES],
        "shortcuts/page.html",
        [*BASE_SCRIPTS, "shortcuts/page.js", *AROUND_SCRIPTS, "shared/beside.js"],
    ),
    "more": (      # another page of tiles
        ["shared/base.css", "shortcuts/page.css", *AROUND_STYLES],
        "shortcuts/page.html",
        [*BASE_SCRIPTS, "shortcuts/page.js", *AROUND_SCRIPTS],
    ),
    "stopwatch": (
        ["shared/base.css", "stopwatch/page.css", *AROUND_STYLES],
        "stopwatch/page.html",
        [*BASE_SCRIPTS, "shared/taskwords.js", *AROUND_SCRIPTS, "stopwatch/page.js"],
    ),
    "tasks": (
        ["shared/base.css", "tasks/page.css", *AROUND_STYLES],
        "tasks/page.html",
        [*BASE_SCRIPTS, "shared/taskwords.js", "tasks/page.js", *AROUND_SCRIPTS],
    ),
    "music": (
        ["shared/base.css", "music/page.css", "shared/beside.css", *AROUND_STYLES],
        "music/page.html",
        [*BASE_SCRIPTS, "shared/volume.js", "music/page.js", *AROUND_SCRIPTS],
    ),
    "agents": (
        ["shared/base.css", "agents/page.css", *AROUND_STYLES],
        "agents/page.html",
        [*BASE_SCRIPTS, *AROUND_SCRIPTS, "agents/page.js"],
    ),
}

# only when Music has another page to show beside it
BESIDE_MUSIC = ["shared/beside.js"]
# only when there is a stopwatch: its time on every page. Before a page's own script, which counts with it
TICKER = ["shared/ticker.css"], ["shared/ticker.js"]

# The pages that can be inside another one, beyond the base: Controls above it, Standby below it, and on a tablet the page
# in the other half. Popups, the island and hotkeys stay with the page around them.
INSIDE = {
    "controls": (["controls/page.css"], "controls/page.html", ["shared/volume.js", "controls/page.js"]),
    "standby": (["standby/page.css"], "standby/page.html", ["standby/page.js"]),
    "tasks": (["tasks/page.css"], "tasks/page.html", ["shared/taskwords.js", "tasks/page.js"]),
    "music": (["music/page.css"], "music/page.html", ["shared/volume.js", "music/page.js"]),
    "agents": (["agents/page.css"], "agents/page.html", ["shared/agents.js", "agents/page.js"]),
}


def script_json(value):
    """JSON that is safe inside a <script>: no text in it can end the element or open a comment."""
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\!--")


def built_in_quotes():
    return json.loads(read("standby/quotes.json"))


def themes():
    """The colours Dekko brings along: {id: {"name": ..., "background": "#...", ...}}."""
    return json.loads(read("shared/themes.json"))


def read(name):
    """Scripts and style sheets without what only explains them: PhoneBox keeps every page in its settings, and saves those often."""
    text = (PAGES_DIR / name).read_text(encoding="utf-8")
    if name.endswith(".css"):
        return re.sub(r"[ \t]*/\*.*?\*/|^[ \t]+", "", text, flags=re.M | re.S)
    return re.sub(r"^[ \t]*(//.*|/\*\*([^*]|\*(?!/))*\*/)\n", "", text, flags=re.M) if name.endswith(".js") else text


def words(locale):
    """How our texts are said in the language of `locale`. {} is English, also where nobody has translated them yet."""
    named = lambda tag: [file for file in sorted(WORDS_DIR.glob("*.json")) if file.stem.lower() == tag or file.stem.lower().split("-")[0] == tag]
    wanted = locale.lower()
    found = named(wanted) or ([] if re.match("zh-(hant|tw|hk|mo)", wanted) else named(wanted.split("-")[0]))      # these write other characters
    return json.loads(found[0].read_text(encoding="utf-8")) if found else {}


# The countries whose week does not start on a Monday, and the country that is meant where a language comes without one (Unicode's CLDR 49)
SUNDAY = """AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US
            VE VI WS YE ZA ZW""".split()
SATURDAY = "AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split()
COUNTRY = {"am": "ET", "ar": "EG", "bn": "BD", "en": "US", "fa": "IR", "fil": "PH", "he": "IL", "hi": "IN", "id": "ID", "is": "IS", "ja": "JP", "km": "KH", "ko": "KR", "lo": "LA", "my": "MM", "ne": "NP", "pt": "BR",
           "ta": "IN", "te": "IN", "th": "TH", "ur": "PK"}


def first_day(config):
    """The day a week starts with, as JavaScript counts them: 0 is Sunday."""
    language, *more = config["locale"].split("-")
    country = next((part.upper() for part in more if re.fullmatch("[A-Za-z]{2}", part)), None if more and not re.fullmatch("[A-Za-z]{4}", more[0]) else COUNTRY.get(language.lower()))
    day = config["weekStarts"] if config["weekStarts"] != "auto" else "sunday" if country in SUNDAY else "saturday" if country in SATURDAY else "monday"
    return {"sunday": 0, "monday": 1, "saturday": 6}[day]


def script(name, said):
    """A script with its texts in that language: say('Today') becomes "Hoje", and say('in {}', time) becomes say("em {}", time)."""
    def put(match):
        text = script_json(said.get(match[1], match[1].split("|")[0]))
        return text if match[2] else "say(" + text
    return re.sub(r"\bsay\('([^']+)'(\))?", put, read(name))


def markup(name, said):
    """The same for the texts between the tags."""
    return re.sub(r">(\s*)([^<>]*[^<>\s])(\s*)(?=<)", lambda match: ">" + match[1] + said.get(match[2], match[2]) + match[3], read(name))


def font_css(google_font):
    """The font list, and the stylesheet to load when the user picked a Google font (off by default)."""
    if not google_font:
        return "", SYSTEM_FONT
    family = google_font.replace(" ", "+")
    link = f"@import url('https://fonts.googleapis.com/css2?family={family}:wght@400;500;600;700;800&display=swap');\n"
    return link, f'"{google_font}", {SYSTEM_FONT}'


def sheet(styles, font):
    font_import, font_list = font
    return font_import + "\n".join(read(part) for part in styles).replace("__FONT__", font_list)


def start(name, settings):
    return [f"const PAGE = {script_json(name)};", f"const CONFIG = {script_json(settings)};"]


def build_layers(names, options, font, head="", said={}):
    """The pages inside another one, in parts that inside.js puts together. The scripts they all start with it takes from the page around them."""
    return {
        "head": head,
        "css": sheet(BASE_STYLES, font),
        "pages": {name: {"css": sheet(INSIDE[name][0], ("", font[1])), "html": markup(INSIDE[name][1], said), "start": "\n".join(start(name, options[name])),
                         "js": "\n".join(script(part, said) for part in INSIDE[name][2])} for name in names},
    }


def build_page(name, settings, layers, font=None, head="", said={}):
    """One page as HTML. `head` is put first; only the demo uses it."""
    styles, body, scripts = PARTS["more" if name.startswith(MORE) else name]
    if settings["stopwatch"]:
        after = scripts.index(AROUND_SCRIPTS[-1]) + 1
        styles, scripts = styles + TICKER[0], scripts[:after] + TICKER[1] + scripts[after:]
    css = sheet(styles, font or font_css(None))
    code = [*start(name, settings), f"const LAYERS = {script_json(layers)};"]
    if name == "music" and settings["beside"]:
        scripts = scripts + BESIDE_MUSIC
    base = len(BASE_SCRIPTS)
    code += [SEAM, *(script(part, said) for part in scripts[:base]), SEAM, *(script(part, said) for part in scripts[base:])]
    code = "\n".join(code)
    if "</script" in code:
        raise ValueError(f"{name}: a script may not contain </script")
    return f"{head}<style>\n{css}</style>\n{markup(body, said)}<script>\n(() => {{\n'use strict';\n{code}\n}})();\n</script>\n"


def build_alone(locale):
    """Standby as a page by itself, with no helper behind it and no other page around it: the file on the website (tools/site.py)."""
    styles, body, scripts = INSIDE["standby"]
    said = words(locale)
    settings = {"alone": True, "locale": locale, "firstDay": first_day({"locale": locale, "weekStarts": "auto"}), "clock24": True, "fahrenheit": False, "meetings": False, "theme": None, "behind": None, "quotes": built_in_quotes()}
    code = "\n".join([*start("standby", settings), *(script(part, said) for part in BASE_SCRIPTS + scripts)])
    return f"<style>\n{sheet(BASE_STYLES + styles, font_css(None))}</style>\n{markup(body, said)}<script>\n(() => {{\n'use strict';\n{code}\n}})();\n</script>\n"


def build_pages(config, apps, font=None, head="", fahrenheit={}, behind=None):
    """All PhoneBox pages: {name: html}. `apps` is what icons.pictures gives: the tiles of every page with ready pictures.
    `fahrenheit` and `behind` are what settings.fahrenheit and settings.behind give."""
    font, said = font or font_css(config["font"]), words(config["locale"])
    shared = {
        "clock24": config["clock"] == "24h",
        "locale": config["locale"],
        "firstDay": first_day(config),
        "stopwatch": config["stopwatch"]["enabled"],
        "tasks": config["tasks"]["enabled"],
        "agents": config["agents"]["enabled"],
        "island": config["music"]["island"],
        "sessionPopups": config["popups"]["sessions"],
        "branches": config["agents"]["enabled"] and config["agents"]["branch"] != "never",
        "computer": said.get(computer.NAME, computer.NAME),
        "theme": theme(config["theme"]),
        "behind": behind,
        "more": [MORE + page["id"] for page in apps["more"]],
    }
    widest = max(max(4, (len(page[part]) + 1) // 2) if part == "grid" else len(page[part]) for page in (apps, *apps["more"]) for part in ("grid", "dock") if page[part])
    beside = None if config["tablet"]["beside"] == "none" else config["tablet"]["beside"]      # the other half of a tablet
    with_tasks = config["tasks"]["enabled"]
    options = {
        "stopwatch": {**shared, "names": config["stopwatch"]["names"], "lengths": config["stopwatch"]["lengths"], "source": tasks_source(config["tasks"], said)},
        "shortcuts": {**shared, "grid": apps["grid"], "dock": apps["dock"], "widest": widest, "beside": beside, "standbyOnLock": config["standby"]["onLock"], "standbyWhenAway": bool(config["standby"]["whenAway"])},
        "tasks": {**shared, "source": tasks_source(config["tasks"], said), "refresh": config["tasks"]["refresh"]},
        "music": {**shared, "beside": "tasks" if beside and with_tasks else None, "lyrics": config["music"]["lyrics"], "openPage": config["music"]["openPage"]},
        "agents": {**shared, **{key: config["agents"][key] for key in ("show", "count", "clear", "hide")}},
        "controls": {**shared, "hiddenControls": hidden_controls(config), "fahrenheit": fahrenheit.get("sensors", False)},
        "standby": {**shared, "meetings": config["meetings"]["enabled"], "quotes": quotes(config), "fahrenheit": fahrenheit.get("weather", False)},
    }
    options.update({MORE + page["id"]: {**shared, "grid": page["grid"], "dock": apps["dock"] if page["dock"] is None else page["dock"], "widest": widest} for page in apps["more"]})
    with_agents = config["agents"]["enabled"]
    inside = {name: ["controls", "standby"] for name in ("stopwatch", "shortcuts", "music", "tasks", "agents", *shared["more"])}
    if beside:
        inside["shortcuts"] += ["tasks"] * with_tasks + ["music"] + ["agents"] * with_agents
        inside["music"] += ["tasks"] if with_tasks else []
    return {name: build_page(name, options[name], build_layers(inside[name], options, font, head, said), font, head, said)
            for name in inside if {"stopwatch": config["stopwatch"]["enabled"], "tasks": with_tasks, "agents": with_agents}.get(name, True)}


def tasks_source(tasks, said):
    """Where the tasks are, for a page whose second list holds those without a date. None for Todoist, where that is the inbox."""
    return {"notes": lambda: {"name": Path(tasks["notes"]).name, "waiting": said.get("your notes", "your notes")},
            "reminders": lambda: {"name": ", ".join(tasks["lists"]) or "Reminders", "waiting": "Reminders"}}.get(tasks["from"], lambda: None)()


def theme(chosen):
    """The colours a page starts with. None leaves it Dekko's own; with "desktop" the computer sends them later."""
    return chosen if isinstance(chosen, dict) else themes().get(chosen)


def quotes(config):
    chosen = config["standby"]["quotes"]
    return built_in_quotes() if chosen == "built-in" else chosen


def hidden_controls(config):
    hidden = []
    if not config["controls"]["focusShortcut"]:
        hidden.append("dnd")
    if not config["recorder"]["enabled"]:
        hidden.append("record")
    return hidden
