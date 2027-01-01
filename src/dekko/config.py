"""Reads config.json: fills in what is left out and says clearly what is wrong with the rest."""
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from . import keys
from .common import CONFIG_DIR, ME
from .computer import computer
from .pages import themes, words

CONFIG_FILE = CONFIG_DIR / "config.json"
ICONS_DIR = CONFIG_DIR / "icons"

LANGUAGE = r"[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*"      # a tag such as en-GB
GRID_MAX, DOCK_MAX, MORE_MAX, TIMED_MAX = 12, 6, 4, 50
TILE_COLOURS = ["#5e5ce6", "#3634a3"]
WEEK_STARTS = ("auto", "monday", "sunday", "saturday")      # "auto": as in the country of `locale`, see pages.first_day
BESIDE = ("auto", "tasks", "music", "agents", "clock", "none")      # what a tablet shows next to the shortcuts
THEME_COLOURS = ("background", "foreground", "accent", "red", "orange", "yellow", "green", "cyan", "purple")

# what a shortcut can open, and what is said when its value is no good
KINDS = {
    "app": "must be the name or path of an app",
    "url": "must start with https:// or http://",
    "path": 'must be the full path of a file or folder, such as "~/Projects"',
    "run": "must be a command in one line, as you would type it in a terminal",
    "keys": 'must be a key combination, such as "ctrl+shift+m"',
}
if computer.NAME == "Mac":
    KINDS["shortcut"] = "must be the name of a shortcut in Apple's Shortcuts app"

DEFAULTS = {
    "phonebox": "http://127.0.0.1:8765",
    "clock": "12h",
    "locale": "en-GB",
    "weekStarts": "auto",
    "font": None,
    "theme": "dekko",
    "wallpaper": False,
    "browsers": ["Google Chrome"],
    "shortcuts": {"grid": [], "dock": [], "more": []},
    "stopwatch": {"enabled": False, "names": [], "lengths": [15, 25, 45, 60, 90], "goal": 0, "sound": True, "line": True, "tasks": True, "inbox": False},
    "tasks": {"enabled": False, "from": "todoist", "notes": None, "lists": [], "refresh": "pull"},
    "agents": {"enabled": False, "show": "both", "count": "used", "branch": "auto", "clear": 0, "hide": []},
    "meetings": {"enabled": False, "calendars": [], "minutesBefore": 2, "links": []},
    "recorder": {"enabled": False, "folder": "~/Movies", "microphone": True},
    "controls": {
        "hideOutputs": [],
        "screenshot": "system",
        "screenshotFolder": "~/Desktop",
        "focusShortcut": None,
    },
    "music": {"island": True, "lyrics": True, "openPage": True, "coverSearch": None, "ignore": [], "always": []},
    "standby": {"onLock": True, "whenAway": 10, "darkAfter": 30, "quotes": "built-in"},
    "tablet": {"beside": "auto"},
    "live": {"show": True, "ignore": []},
    "popups": {"sessions": True},
    "notifications": {"enabled": False, "show": "title", "from": "picked", "apps": []},      # of other apps; not on a Mac, which lets nobody read them
    "updates": {"check": False},      # CONTRIBUTING.md: what asks somebody outside is off until the user turns it on
}
for key, value in computer.DEFAULTS.items():      # a few differ on Linux and Windows
    DEFAULTS[key] = {**DEFAULTS[key], **value} if isinstance(value, dict) else value


class ConfigError(Exception):
    """Something in config.json that the user has to fix. The text says where and what."""


def first():
    """What config.json holds before anybody changed anything in it: this computer's own apps, its language and its clock."""
    tag, day24 = computer.ways()
    ways = {} if day24 is None else {"clock": "24h" if day24 else "12h"}
    if tag and re.fullmatch(LANGUAGE, tag) and (tag.lower().split("-")[0] == "en" or words(tag)):      # German days among English words would look broken
        ways["locale"] = tag
    return {**ways, **computer.first_config()}


def load(path=CONFIG_FILE):
    path = Path(path).expanduser()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise ConfigError(f"{path} does not exist yet. {ME} settings makes one.") from None
    except json.JSONDecodeError as error:
        raise ConfigError(f"{path}, line {error.lineno}: not valid JSON ({error.msg}).") from None
    return check(raw)


def check(raw):
    """The full config: DEFAULTS with the user's values on top, every value checked."""
    config = _merge(DEFAULTS, raw, "")
    _need(_is_local(config["phonebox"]), "phonebox", "must be an address on this computer, such as http://127.0.0.1:8765")
    _need(config["clock"] in ("12h", "24h"), "clock", 'must be "12h" or "24h"')
    _need(config["weekStarts"] in WEEK_STARTS, "weekStarts", 'must be "auto", "monday", "sunday" or "saturday"')
    _need(re.fullmatch(LANGUAGE, config["locale"]), "locale", 'must be a language tag such as "en-GB"')
    _need(config["font"] is None or re.fullmatch(r"[A-Za-z0-9 ]{2,40}", config["font"]), "font", "must be null or the name of a Google font")
    _need(config["browsers"] and all(_is_name(name) for name in config["browsers"]), "browsers", "must name at least one browser")
    _need(_is_theme(config["theme"]), "theme", f'must be one of {", ".join(_theme_names())}, or colours of your own: '
          '{"background": "#1a1b26", "foreground": "#c0caf5", "accent": "#7aa2f7"}')
    _need(config["controls"]["screenshot"] in computer.SCREENSHOTS or _is_app_link(config["controls"]["screenshot"]), "controls.screenshot",
          'must be "system" or an app link such as "shottr://grab/area"')
    _need(_is_names(config["controls"]["hideOutputs"]), "controls.hideOutputs", "must be a list of names")
    _need(_is_names(config["stopwatch"]["names"]), "stopwatch.names", "must be a list of names")
    _need(len(config["stopwatch"]["names"]) <= TIMED_MAX, "stopwatch.names", f"holds at most {TIMED_MAX}")
    lengths = config["stopwatch"]["lengths"]
    _need(isinstance(lengths, list) and 1 <= len(lengths) <= 6 and all(type(one) is int and 1 <= one <= 600 for one in lengths), "stopwatch.lengths",
          "must be one to six whole numbers of minutes, from 1 to 600")
    _need(0 <= config["stopwatch"]["goal"] <= 24, "stopwatch.goal", "must be a whole number of hours a day, from 0 (none) to 24")
    _need(config["tasks"]["from"] in computer.TASKS_FROM, "tasks.from", "must be " + " or ".join(f'"{name}"' for name in computer.TASKS_FROM))
    _need(_is_names(config["tasks"]["lists"]), "tasks.lists", "must be a list of names")
    _need(config["tasks"]["refresh"] in ("pull", "tap"), "tasks.refresh", 'must be "pull" or "tap"')
    notes = config["tasks"]["notes"]
    _need((notes is None and config["tasks"]["from"] != "notes") or (notes and _is_full_path(notes) and notes != "~" and "\n" not in notes), "tasks.notes",
          'must be the full path of a file or folder with your tasks, such as "~/Notes" or "~/todo.txt"')
    _need(not notes or Path(notes).expanduser() not in (Path.home(), Path(Path.home().anchor)), "tasks.notes", "must be the folder of your notes, not everything you have")
    _need(config["agents"]["show"] in ("both", "sessions", "limits"), "agents.show", 'must be "both", "sessions" or "limits"')
    _need(config["agents"]["count"] in ("used", "left"), "agents.count", 'must be "used" or "left"')
    _need(config["agents"]["branch"] in ("auto", "always", "never"), "agents.branch", 'must be "auto", "always" or "never"')
    _need(0 <= config["agents"]["clear"] <= 600, "agents.clear", "must be 0 (never) to 600 minutes")
    _need(_is_names(config["agents"]["hide"]), "agents.hide", "must be a list of names")
    _need(0 <= config["meetings"]["minutesBefore"] <= 30, "meetings.minutesBefore", "must be 0 to 30")
    _need(_is_names(config["live"]["ignore"]), "live.ignore", "must be a list of names")
    _need(config["notifications"]["show"] in ("app", "title", "all"), "notifications.show", 'must be "app", "title" or "all"')
    _need(config["notifications"]["from"] in ("picked", "every"), "notifications.from", 'must be "picked" or "every"')
    _need(_is_names(config["notifications"]["apps"]), "notifications.apps", "must be a list of names")
    away, dark = config["standby"]["whenAway"], config["standby"]["darkAfter"]
    for key, minutes in (("whenAway", away), ("darkAfter", dark)):
        _need(0 <= minutes <= 600, f"standby.{key}", "must be 0 (never) to 600 minutes")
    _need(not away or not dark or dark > away, "standby.darkAfter", f"must be more than standby.whenAway, which is {away}, or 0 for never")
    for key in ("ignore", "always"):
        _need(_is_names(config["music"][key]), f"music.{key}", "must be a list of names")
    country = config["music"]["coverSearch"]
    _need(country is None or re.fullmatch(r"[A-Z]{2}", country), "music.coverSearch", 'must be null or a country code such as "US"')
    _need(config["tablet"]["beside"] in BESIDE, "tablet.beside", "must be " + " or ".join(f'"{name}"' for name in BESIDE))
    quotes = config["standby"]["quotes"]
    _need(quotes == "built-in" or (isinstance(quotes, list) and all(_is_quote(quote) for quote in quotes)), "standby.quotes",
          'must be "built-in" or a list of ["text", "author"]')
    for i, group in enumerate(config["meetings"]["calendars"]):
        where = f"meetings.calendars[{i}]"
        _need(isinstance(group, dict) and set(group) == {"name", "include"} and _is_name(group["name"]) and _is_names(group["include"]),
              where, 'must be {"name": "...", "include": ["calendar or account name", ...]}')
    for i, pattern in enumerate(config["meetings"]["links"]):
        where = f"meetings.links[{i}]"
        _need(isinstance(pattern, dict) and set(pattern) == {"name", "host"} and all(_is_name(value) for value in pattern.values()),
              where, 'must be {"name": "...", "host": "meet.example.com"}')
    config["shortcuts"] = _shortcuts(config["shortcuts"], config["browsers"][0])
    return config


def _merge(defaults, raw, where):
    _need(isinstance(raw, dict), where or "config.json", "must be an object { }")
    unknown = [key for key in raw if key not in defaults and key not in ("$comment", "$schema")]
    if unknown:
        raise ConfigError(f"{_path(where, unknown[0])}: no such setting. Known here: {', '.join(defaults)}.")
    merged = {}
    for key, default in defaults.items():
        value = raw.get(key, default)
        place = _path(where, key)
        if isinstance(default, dict):
            value = _merge(default, value, place)
        elif place == "wallpaper":
            _need(isinstance(value, bool) or value == "phonebox", place, 'must be true, false or "phonebox"')
        elif isinstance(default, bool):
            _need(isinstance(value, bool), place, "must be true or false")
        elif isinstance(default, int):
            _need(isinstance(value, int) and not isinstance(value, bool), place, "must be a whole number")
        elif isinstance(default, list):
            _need(isinstance(value, list), place, "must be a list [ ]")
        elif default is None:
            _need(value is None or isinstance(value, str), place, "must be a text or null")
        elif key not in ("quotes", "theme"):      # these may be a text or something else; `check` looks at them
            _need(isinstance(value, str) and value, place, "must be a text")
        merged[key] = value
    return merged


def _shortcuts(lists, first_browser):
    """Gives every app and site an id of its own. An id comes from its name, so it stays the same between installs."""
    taken, result = set(), {}
    for part, most in (("grid", GRID_MAX), ("dock", DOCK_MAX)):
        items = lists[part]
        _need(len(items) <= most, f"shortcuts.{part}", f"holds at most {most} items")
        result[part] = [_shortcut(item, f"shortcuts.{part}[{i}]", first_browser, taken) for i, item in enumerate(items)]
    _need(result["grid"] or result["dock"], "shortcuts", "needs at least one app or site")
    _need(len(lists["more"]) <= MORE_MAX, "shortcuts.more", f"holds at most {MORE_MAX} pages")
    result["more"], names = [], set()
    for n, page in enumerate(lists["more"]):
        where = f"shortcuts.more[{n}]"
        _need(isinstance(page, dict), where, "must be an object { }")
        unknown = [key for key in page if key not in ("name", "grid", "dock", "$comment")]
        _need(not unknown, where, f"has no setting “{unknown[0] if unknown else ''}”. Known: dock, grid, name")
        _need(_is_name(page.get("name")), where, 'needs a "name"')
        for part, most in (("grid", GRID_MAX), ("dock", DOCK_MAX)):
            _need(isinstance(page.get(part, []), list), f"{where}.{part}", "must be a list [ ]")
            _need(len(page.get(part, [])) <= most, f"{where}.{part}", f"holds at most {most} items")
        _need(page.get("grid") or page.get("dock"), where, "needs at least one app or site")
        # no "dock": the one of the first page stays below, as on the home screen of a phone
        result["more"].append({"id": _slug(page["name"], names), "name": page["name"], **{
            part: None if part == "dock" and part not in page else [_shortcut(item, f"{where}.{part}[{i}]", first_browser, taken) for i, item in enumerate(page.get(part, []))]
            for part in ("grid", "dock")}})
    return result


def tiles(config):
    """Every tile there is, of all pages, each once."""
    return [item for page in (config["shortcuts"], *config["shortcuts"]["more"]) for part in ("grid", "dock") for item in page[part] or []]


def _slug(name, taken):
    """An id made of a name. One that is taken already gets a number."""
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "item"
    slug, number = base, 2
    while slug in taken:
        slug, number = f"{base}-{number}", number + 1
    taken.add(slug)
    return slug


def _shortcut(item, where, first_browser, taken):
    _need(isinstance(item, dict), where, "must be an object { }")
    known = {"name", *KINDS, "match", "browser", "icon", "glyph", "colours"}
    unknown = [key for key in item if key not in known]
    _need(not unknown, where, f"has no setting “{unknown[0] if unknown else ''}”. Known: {', '.join(sorted(known))}")
    _need(_is_name(item.get("name")), where, 'needs a "name"')
    kinds = [kind for kind in KINDS if kind in item]
    _need(len(kinds) == 1, where, "needs one of " + ", ".join(f'"{kind}"' for kind in KINDS))
    kind, opens = kinds[0], item[kinds[0]]
    slug = _slug(item["name"], taken)
    for key in ("icon", "glyph"):
        _need(item.get(key) is None or _is_name(item[key]), f"{where}.{key}", "must be a text")
    result = {"id": slug, "name": item["name"], "icon": item.get("icon"), "glyph": item.get("glyph"), "colours": item.get("colours")}
    if result["colours"] is not None:
        _need(isinstance(result["colours"], list) and len(result["colours"]) == 2 and all(isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", c) for c in result["colours"]),
              f"{where}.colours", 'must be two colours, such as ["#5e5ce6", "#3634a3"]')
    result[kind] = opens
    if kind != "url":
        _need(isinstance(opens, str) and 0 < len(opens.strip()) and len(opens) <= 2000 and "\n" not in opens, f"{where}.{kind}", KINDS[kind])
        _need(kind != "path" or _is_full_path(opens), f"{where}.path", KINDS["path"])
        if kind == "keys":
            try:
                keys.for_phonebox(opens)
            except ValueError as error:
                raise ConfigError(f"{where}.keys {error}.") from None
        _need("match" not in item and "browser" not in item, where, '"match" and "browser" belong to a "url"')
        return result
    parts = urlsplit(opens) if isinstance(opens, str) else None
    _need(parts and parts.scheme in ("http", "https") and parts.netloc, f"{where}.url", KINDS["url"])
    for key in ("match", "browser"):
        _need(item.get(key) is None or _is_name(item[key]), f"{where}.{key}", "must be a text")
    result["match"] = item.get("match")
    result["browser"] = item.get("browser") or first_browser
    return result


def _path(where, key):
    return f"{where}.{key}" if where else key


def _need(ok, where, problem):
    if not ok:
        raise ConfigError(f"{where} {problem}.")


def _is_name(value):
    return isinstance(value, str) and 0 < len(value) <= 200 and "\n" not in value


def _is_names(value):
    return isinstance(value, list) and all(_is_name(item) for item in value)


def _is_full_path(value):
    return value == "~" or value.startswith(("~/", "~\\") if computer.NAME == "PC" else "~/") or Path(value).is_absolute()


def _is_quote(value):
    return isinstance(value, list) and len(value) == 2 and all(isinstance(part, str) for part in value)


def _theme_names():
    return ("dekko", *computer.THEMES, *themes())


def _is_theme(value):
    if isinstance(value, dict):
        return {"background", "foreground"} <= set(value) <= set(THEME_COLOURS) and all(isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", c) for c in value.values())
    return value in _theme_names()


def _is_local(value):
    return re.fullmatch(r"http://(127\.0\.0\.1|localhost)(:\d{1,5})?", value) is not None


def _is_app_link(value):
    return re.fullmatch(r"[a-z][a-z0-9+.-]+://\S+", value) is not None and not value.startswith(("http:", "https:", "file:", "javascript:"))
