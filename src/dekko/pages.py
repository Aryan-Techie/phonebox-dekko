"""Turns the sources in pages/ into one HTML text per PhoneBox page.

A page is plain files put together in order: styles, markup, then one script function that holds the settings, the
shared runtime and the page's own code. There is no build step beyond that, so what runs on the phone reads like the
source.
"""
import json
from pathlib import Path

from .computer import computer

PAGES_DIR = Path(__file__).resolve().parents[2] / "pages"
SYSTEM_FONT = '-apple-system, "SF Pro Text", Roboto, system-ui, sans-serif'

# page -> its styles, its markup, its scripts, in order
PARTS = {
    "shortcuts": (
        ["shared/base.css", "shortcuts/page.css", "shortcuts/layers.css", "shared/popups.css", "shared/live.css"],
        "shortcuts/page.html",
        ["shared/glyphs.js", "shared/base.js", "shared/theme.js", "shared/press.js", "shortcuts/page.js", "shared/popups.js", "shared/live.js",
         "shared/hotkeys.js", "shared/swipe.js", "shortcuts/layers.js"],
    ),
    "tasks": (
        ["shared/base.css", "tasks/page.css", "shared/popups.css", "shared/live.css"],
        "tasks/page.html",
        ["shared/glyphs.js", "shared/base.js", "shared/theme.js", "shared/press.js", "tasks/page.js", "shared/popups.js", "shared/live.js", "shared/hotkeys.js"],
    ),
    "music": (
        ["shared/base.css", "music/page.css", "shared/popups.css", "shared/live.css"],
        "music/page.html",
        ["shared/glyphs.js", "shared/base.js", "shared/theme.js", "shared/press.js", "shared/volume.js", "music/page.js", "shared/popups.js", "shared/live.js",
         "shared/hotkeys.js"],
    ),
    "controls": (
        ["shared/base.css", "controls/page.css"],
        "controls/page.html",
        ["shared/glyphs.js", "shared/base.js", "shared/theme.js", "shared/press.js", "shared/volume.js", "controls/page.js"],
    ),
    "standby": (
        ["shared/base.css", "standby/page.css"],
        "standby/page.html",
        ["shared/glyphs.js", "shared/base.js", "shared/theme.js", "shared/press.js", "standby/page.js"],
    ),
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
    return (PAGES_DIR / name).read_text(encoding="utf-8")


def font_css(google_font):
    """The font list, and the stylesheet to load when the user picked a Google font (off by default)."""
    if not google_font:
        return "", SYSTEM_FONT
    family = google_font.replace(" ", "+")
    link = f"@import url('https://fonts.googleapis.com/css2?family={family}:wght@400;500;600;700;800&display=swap');\n"
    return link, f'"{google_font}", {SYSTEM_FONT}'


def build_page(name, settings, layers=None, font=None, head=""):
    """One page as HTML. `head` is put first; only the demo uses it."""
    styles, markup, scripts = PARTS[name]
    font_import, font_list = font if font else font_css(None)
    css = font_import + "\n".join(read(part) for part in styles).replace("__FONT__", font_list)
    code = [f"const PAGE = {script_json(name)};", f"const CONFIG = {script_json(settings)};"]
    if layers:
        code.append(f"const LAYERS = {script_json(layers)};")
    code += [read(part) for part in scripts]
    script = "\n".join(code)
    if "</script" in script:
        raise ValueError(f"{name}: a script may not contain </script")
    return f"{head}<style>\n{css}</style>\n{read(markup)}<script>\n(() => {{\n'use strict';\n{script}\n}})();\n</script>\n"


def build_pages(config, apps, font=None, head=""):
    """All PhoneBox pages: {name: html}. `apps` is {"grid": [...], "dock": [...]} with ready pictures."""
    font = font or font_css(config["font"])
    shared = {
        "clock24": config["clock"] == "24h",
        "locale": config["locale"],
        "tasks": config["tasks"]["enabled"],
        "sessionPopups": config["popups"]["sessions"],
        "computer": computer.NAME,
        "theme": theme(config["theme"]),
    }
    options = {
        "shortcuts": {**shared, **apps, "standbyOnLock": config["standby"]["onLock"], "standbyWhenAway": bool(config["standby"]["whenAway"])},
        "tasks": {**shared, "source": tasks_source(config["tasks"])},
        "music": {**shared, "lyrics": config["music"]["lyrics"]},
        "controls": {**shared, "hiddenControls": hidden_controls(config)},
        "standby": {**shared, "meetings": config["meetings"]["enabled"], "quotes": quotes(config)},
    }
    layers = {name: build_page(name, options[name], font=font, head=head) for name in ("controls", "standby")}
    pages = {"shortcuts": build_page("shortcuts", options["shortcuts"], layers, font, head)}
    for name in ("tasks", "music"):
        if name == "music" or config["tasks"]["enabled"]:
            pages[name] = build_page(name, options[name], font=font, head=head)
    return pages


def tasks_source(tasks):
    """Where the tasks are, for a page whose second list holds those without a date. None for Todoist, where that is the inbox."""
    return {"notes": lambda: {"name": Path(tasks["notes"]).name, "waiting": "your notes"},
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
