"""What Dekko adds to PhoneBox's settings, and how it is added and taken out again.

Everything Dekko owns has an id that starts with "dekko-". Nothing here talks to PhoneBox: these are plain functions on
the settings document, so the tests can check that everything else stays exactly as it was.
"""
from copy import deepcopy

from . import keys
from .computer import computer
from .config import TIMED_MAX, tiles
from .pages import MORE

PREFIX = "dekko-"

PAGE_TITLES = {"stopwatch": ("Stopwatch", "⏱️"), "tasks": ("Tasks", "✅"), "shortcuts": ("Shortcuts", "📱"), "music": ("Music", "🎵"), "agents": ("Agents", "✳️")}
NOTE = "<!-- Dekko makes this page. To change it, run: dekko settings. What you change here is gone after the next Apply. -->\n"      # what one finds in PhoneBox's own editor
NUMBER = {"min": 1, "max": 999999, "step": 1}      # a task, a meeting or a sound output, named by its number
LONGEST = 600      # minutes of a timer
SPLIT = {"min": 28, "max": 72, "step": 1}      # what Today gets of the Tasks page, in percent
PROCESS_MAX = 2 ** 32 - 1      # a session is named by the number of its process
APP_MAX = 2 ** 32 - 1      # an app by a number made of its id (helper/dekko_helper/notices.py)
TRAIL = {"min": 1, "max": 99, "step": 1}      # the page before times ten plus the page on screen (pages/shared/hotkeys.js)
PROJECT = {"min": 0, "max": 999999, "step": 1}      # a project of Todoist's by its number, 0 for the inbox
TASK_MOVES = ("today", "tomorrow", "weekend", "next-week", "no-date", "p1", "p2", "p3", "p4")

# Display settings that suit the pages. Only `install --recommended` touches them, and uninstall puts them back.
RECOMMENDED = {
    "theme": "amoled",
    "pageBar": "hidden",
    "pageAnimation": "slide",
    "ringPages": True,
    "pageEdgesCutout": True,
    "homePage": PREFIX + "shortcuts",
    "finishToast": False,
    "pixelShift": True,
}


def wanted(config, pages):
    """The pages, shortcuts and rules Dekko needs for this config."""
    titles = {}
    for name, title in PAGE_TITLES.items():
        titles[name] = title
        if name == "shortcuts":      # its other pages come right after it
            titles.update({MORE + page["id"]: (page["name"], title[1]) for page in config["shortcuts"]["more"]})
    return {
        "pages": [_page(name, title, pages[name]) for name, title in titles.items() if name in pages],
        "shortcuts": list(_shortcuts(config)),
        "rules": list(_rules(config)),
    }


def fahrenheit(settings):
    """What the owner chose in PhoneBox, which always sends Celsius: {"weather": bool, "sensors": bool}."""
    weather = (settings.get("weather") or {}).get("unit") == "fahrenheit"
    sensors = (settings.get("display") or {}).get("sensorTemperatureUnit")      # "weather": the same as there
    return {"weather": weather, "sensors": sensors == "fahrenheit" if sensors in ("celsius", "fahrenheit") else weather}


def behind(chosen, settings):
    """The darkest and the brightest grey that PhoneBox may show behind our pages, or None if nothing of it is to be seen. It lays black
    over a picture, and white with its theme White: 45 % of it, unless somebody moves *Darken*."""
    if chosen["wallpaper"] != "phonebox":
        return None
    return [115, 255] if (settings.get("display") or {}).get("theme") == "white" else [0, 140]


def _page(name, title, html):
    title, icon = title
    return {
        "id": PREFIX + name,
        "title": title,
        "icon": icon,
        "enabled": True,
        "appearance": {"pagePadding": 0, "gap": 0},
        "widgets": [{
            "id": PREFIX + name + "-page",
            "type": "html",
            "x": 0, "y": 0, "w": 12, "h": 6,
            "options": {"html": NOTE + html, "transparent": True, "swipe": True},
            "appearance": {"radius": 0, "padding": 0, "border": False, "shadow": False},
        }],
    }


def _shortcut(name, label, starts, value=None):
    """`starts` is one of PhoneBox's own commands, or a program and its words."""
    cmd, args = (starts, None) if isinstance(starts, str) else starts
    item = {"id": PREFIX + name, "label": "Dekko: " + label, "icon": "📱", "cmd": cmd}
    if args:
        item["args"] = args
    if value:
        item["value"] = value
    return item


def _shortcuts(config):
    tap, task = computer.tap, computer.task
    for item in tiles(config):
        if item.get("keys"):      # PhoneBox presses them itself, so these it does hold
            yield _shortcut("open-" + item["id"], "press " + item["name"], ("builtin:keys", keys.for_phonebox(item["keys"])))
            continue
        yield _shortcut("open-" + item["id"], "open " + item["name"], tap("open " + item["id"]))      # only its id: PhoneBox and the phone never hold what it opens or runs
        yield _shortcut("close-" + item["id"], "close " + item["name"], tap("close " + item["id"]))

    yield _shortcut("volume", "volume", tap("volume {value}"), {"min": 0, "max": 100, "step": 1})
    yield _shortcut("mute", "mute", "builtin:mute")
    yield _shortcut("previous", "previous song", tap("media prev"))
    yield _shortcut("play", "play or pause", tap("media playpause"))
    if config["music"]["island"]:
        yield _shortcut("play-here", "play or pause, and stay on the page", tap("media here"))
    yield _shortcut("next", "next song", tap("media next"))
    yield _shortcut("seek", "seek", tap("seek {value}"), {"min": 0, "max": 36000000, "step": 1})
    if config["music"]["lyrics"]:
        yield _shortcut("lyrics", "lyrics open or closed", tap("lyrics {value}"), {"min": 0, "max": 1, "step": 1})

    yield _shortcut("output", "sound output", tap("output {value}"), NUMBER)
    yield _shortcut("refresh", "send sound outputs again", tap("refresh"))
    yield _shortcut("screenshot", "screenshot", tap("screenshot"))
    yield _shortcut("screenshots-folder", "screenshots folder", tap("screenshots-folder"))
    yield _shortcut("lock", "lock", tap("lock"))
    yield _shortcut("screen-saver", "screen saver", tap("screen-saver"))
    yield _shortcut("screens-off", "screens off", "builtin:monitor-off")
    yield _shortcut("sleep", "sleep", tap("sleep"))
    if config["controls"]["focusShortcut"]:
        yield _shortcut("dnd", "Do Not Disturb", tap("dnd"))
    if config["live"]["show"]:
        yield _shortcut("microphone", "microphone on or off", tap("microphone"))
    if config["recorder"]["enabled"]:
        yield _shortcut("record", "record the screen", tap("record"))
    if config["meetings"]["enabled"]:
        yield _shortcut("join", "join a meeting", tap("join {value}"), NUMBER)

    yield _shortcut("shown", "which page is on screen, for the hotkeys", tap("shown {value}"), TRAIL)

    if config["agents"]["enabled"] or config["popups"]["sessions"]:
        yield _shortcut("session", "show the window of an AI session", tap("session {value}"), {**NUMBER, "max": PROCESS_MAX})

    if config["notifications"]["enabled"]:
        yield _shortcut("notice", "open the app a notification came from", tap("notice {value}"), {**NUMBER, "max": APP_MAX})

    if config["stopwatch"]["enabled"]:
        yield _shortcut("stopwatch-start", "start the stopwatch, for a task", task("start {value}", "stopwatch"), {**NUMBER, "min": 0})
        yield _shortcut("stopwatch-name", "start the stopwatch, for a name of yours", task("name {value}", "stopwatch"), {**NUMBER, "max": TIMED_MAX})
        yield _shortcut("stopwatch-named", "start the stopwatch, for a name of yours and so many minutes", task("named {value}", "stopwatch"), {**NUMBER, "min": 1000, "max": TIMED_MAX * 1000 + LONGEST})
        yield _shortcut("stopwatch-for-name", "say that the time is for a name of yours", task("for-name {value}", "stopwatch"), {**NUMBER, "min": 0, "max": TIMED_MAX})
        yield _shortcut("stopwatch-new", "ask on the computer for a new name, and start", task("new {value}", "stopwatch"), {**NUMBER, "min": 0, "max": LONGEST})
        yield _shortcut("stopwatch-forget", "remove a name of yours", task("forget {value}", "stopwatch"), {**NUMBER, "max": TIMED_MAX})
        yield _shortcut("stopwatch-length", "how long the next timer is, or none", task("length {value}", "stopwatch"), {**NUMBER, "min": 0, "max": LONGEST})
        yield _shortcut("stopwatch-timer", "start a timer", task("timer {value}", "stopwatch"), {**NUMBER, "max": LONGEST})
        yield _shortcut("stopwatch-task", "start the stopwatch, for a task and so many minutes", task("task {value}", "stopwatch"), {**NUMBER, "min": 1000, "max": NUMBER["max"] * 1000 + LONGEST})
        yield _shortcut("stopwatch-for-task", "say that the time is for a task, or for nothing", task("for-task {value}", "stopwatch"), {**NUMBER, "min": 0})
        yield _shortcut("stopwatch-goal", "hours a day to reach, or none", task("goal {value}", "stopwatch"), {**NUMBER, "min": 0, "max": 24})
        for word, label in (("sound", "a sound at the end of a timer, or none"), ("line", "names and tasks on the stopwatch, or none"), ("tasks", "tasks of today on the stopwatch, or none"), ("inbox", "tasks of the inbox on the stopwatch, or none")):
            yield _shortcut("stopwatch-" + word, label, task(word + " {value}", "stopwatch"), {**NUMBER, "min": 0, "max": 1})
        for word, label in (("more", "five minutes more for the timer"), ("again", "the same once more"), ("break", "a break of five minutes"), ("pause", "pause the stopwatch"), ("resume", "go on with the stopwatch"), ("finish", "finish the stopwatch"), ("undo", "take the end of the stopwatch back"),
                            ("for-new", "ask on the computer for a new name, for what runs"), ("cancel-new", "do not ask for a new name any more")):
            yield _shortcut("stopwatch-" + word, label, task(word, "stopwatch"))

    if config["tasks"]["enabled"]:
        yield _shortcut("task-sync", "sync tasks", task("sync"))
        yield _shortcut("task-done", "complete a task", task("done {value}"), NUMBER)
        yield _shortcut("task-open", "open a task", task("open {value}"), NUMBER)
        yield _shortcut("task-split", "how wide today's tasks are", task("split {value}"), SPLIT)
        if config["tasks"]["from"] == "todoist":
            yield _shortcut("task-project", "which project the second list shows", task("project {value}"), PROJECT)
        for move in TASK_MOVES:
            yield _shortcut("task-" + move, "task to " + move, task(move + " {value}"), NUMBER)


def _rules(config):
    def rule(name, title, page, priority, pushed=None):
        then = {"then": "goto", "page": PREFIX + page} if page else {"then": "night"}
        return {
            "id": PREFIX + name, "name": "Dekko: " + title, "enabled": True, "when": "push", "match": PREFIX + (pushed or name),
            **then, "whileActive": True, "priority": priority, "forSec": 0, "cooldownMin": 0,
            "countdownSec": 0, "sound": False,
        }
    if config["standby"]["onLock"]:
        yield rule("locked", f"Standby while the {computer.NAME} is locked", "shortcuts", 9)
    if config["music"]["openPage"]:
        yield rule("music", "Music page while music plays", "music", 6, "open-music")      # not when the island on another page set it going
    if config["standby"]["whenAway"]:
        yield rule("away", "Standby while nobody is there", "shortcuts", 5)
    if config["standby"]["darkAfter"]:
        yield rule("dark", "dark screen while nobody is there for long", None, 4)      # PhoneBox's night clock, at its own low brightness


# ---- adding and removing

PARTS = ("pages", "shortcuts", "rules")


def ids(want):
    """What the installer writes down, so that later only these are taken for Dekko's: {part: [ids]}."""
    return {part: [item["id"] for item in want[part]] for part in PARTS}


def is_ours(item):
    return isinstance(item, dict) and str(item.get("id", "")).startswith(PREFIX)


def _by_id(items):
    return {item["id"]: item for item in items or [] if isinstance(item, dict) and "id" in item}


def _overlay(old, new):
    """`new` laid over `old`: fields only PhoneBox knows about stay, so a second install finds nothing to change."""
    if isinstance(old, dict) and isinstance(new, dict):
        return {**old, **{key: _overlay(old.get(key), value) for key, value in new.items()}}
    if isinstance(old, list) and isinstance(new, list) and new and len(_by_id(new)) == len(new):
        wanted, there = _by_id(new), _by_id(old)      # widgets: Dekko's own is brought up to date, one the user added stays
        return [_overlay(item, wanted[item["id"]]) if isinstance(item, dict) and item.get("id") in wanted else item for item in old] \
            + [deepcopy(item) for item in new if item["id"] not in there]
    if isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        return [_overlay(a, b) for a, b in zip(old, new)]
    return deepcopy(new)


def apply(settings, want, installed=None):
    """A copy of the settings with Dekko's items added, or brought up to date where they are. `installed` is what `ids`
    gave the last time: of those, the ones no longer wanted go. Nothing else is touched or moved."""
    result = deepcopy(settings)
    for part, items in want.items():
        wanted, old = _by_id(items), set((installed or {}).get(part) or [])
        merged = []
        for item in result.get(part) or []:
            id = item.get("id") if isinstance(item, dict) else None
            if id in wanted:
                new = _overlay(item, wanted.pop(id))
                if "enabled" in item:
                    new["enabled"] = item["enabled"]         # switched off in PhoneBox stays off
                merged.append(new)
            elif id not in old:
                merged.append(item)
        order = [item["id"] for item in items]
        for id, item in wanted.items():      # after the one it follows in Dekko's own order. The first one: before the one that follows it
            there = [item.get("id") if isinstance(item, dict) else None for item in merged]
            place = there.index(order[order.index(id) - 1]) + 1 if order.index(id) else next((there.index(other) for other in order if other in there), len(merged))
            merged.insert(place, deepcopy(item))
        result[part] = merged
    return result


def remove(settings, installed=None):
    """A copy of the settings without Dekko's items, and without a home page or page choice that names one of them. Without
    a record of what was installed, everything with Dekko's prefix goes."""
    def gone(part, id):
        return str(id or "").startswith(PREFIX) if installed is None else id in (installed.get(part) or [])

    result = deepcopy(settings)
    for part in PARTS:
        if part in result:
            result[part] = [item for item in result[part] or [] if not (isinstance(item, dict) and gone(part, item.get("id")))]
    for phone in result.get("phones") or []:
        if isinstance(phone, dict) and phone.get("pages"):
            phone["pages"] = [id for id in phone["pages"] if not gone("pages", id)]
    for holder in [result.get("display"), *(result.get("phones") or [])]:
        if isinstance(holder, dict) and gone("pages", holder.get("homePage")):
            holder["homePage"] = None
    return result


# PhoneBox's own Shortcuts page shows every shortcut there is, unless it is told which. It would fill with Dekko's, which
# are of no use there. So a grid without a choice gets one: the user's own shortcuts, the same as it showed before.

def _grids(node):
    if isinstance(node, dict):
        if node.get("type") == "shortcuts" and node.get("id"):
            yield node
        node = list(node.values())
    for part in node if isinstance(node, list) else []:
        yield from _grids(part)


def _placed_grids(settings):
    """(what names it: its page and itself, the grid). Two pages may each have a widget with the same id."""
    for page in settings.get("pages") or []:
        for widget in _grids(page):
            yield (page.get("id"), widget["id"]), widget


def keep_grids(settings, kept=()):
    """(settings in which PhoneBox's grids leave Dekko's shortcuts out, what `free_grids` needs to undo it). `kept` is what
    it gave the last time: a grid that still has that choice gets it again, with the shortcuts made since."""
    result, before, now = deepcopy(settings), {(grid["page"], grid["widget"]): grid for grid in kept}, []
    own = [item["id"] for item in result.get("shortcuts") or [] if isinstance(item, dict) and "id" in item and not is_ours(item)] or [PREFIX + "none"]
    for place, widget in _placed_grids(result):
        options, old = widget.get("options") or {}, before.get(place)
        if options.get("ids") and not (old and options["ids"] == old["ids"]):
            continue      # the user's own choice
        now.append({"page": place[0], "widget": place[1], "ids": own, "before": old["before"] if old and options.get("ids") else widget.get("options")})
        widget["options"] = {**options, "ids": list(own)}
    return result, now


def free_grids(settings, kept):
    """Undoes `keep_grids`. A grid whose choice was changed since then keeps it."""
    result, kept = deepcopy(settings), {(grid["page"], grid["widget"]): grid for grid in kept}
    for place, widget in _placed_grids(result):
        grid = kept.get(place)
        options = widget.get("options") or {}
        if not grid or options.get("ids") != grid["ids"]:
            continue
        before = grid["before"] or {}
        options = {key: value for key, value in options.items() if key != "ids"}
        widget["options"] = {**options, **({"ids": before["ids"]} if "ids" in before else {})}
        if grid["before"] is None and not widget["options"]:
            del widget["options"]
    return result


def phones_without(settings, want):
    """Names of phones that show a choice of pages made in PhoneBox's settings, with none of Dekko's in it."""
    pages = set(ids(want)["pages"])
    return [str(phone.get("name") or phone.get("id") or "a phone") for phone in settings.get("phones") or []
            if isinstance(phone, dict) and phone.get("pages") and not pages & set(phone["pages"])]


def recommend(settings):
    """(settings with the recommended display values, the values they had before)"""
    result = deepcopy(settings)
    display = result.setdefault("display", {})
    before = {key: display.get(key) for key in RECOMMENDED if display.get(key) != RECOMMENDED[key]}
    display.update(RECOMMENDED)
    return result, before


def restore(settings, before, part="display", made=RECOMMENDED):
    """Puts back display values that are still what `recommend` made them. One changed since then stays."""
    result = deepcopy(settings)
    values = result.setdefault(part, {}) if before else {}
    for key, value in before.items():
        if values.get(key) == made.get(key):
            values[key] = value
    return result


PANEL = {"enabled": True, "browserPanel": True}      # PhoneBox answers in the network, browsers too


def open_panel(settings):
    """(settings with PhoneBox's browser panel on, the values it had before)"""
    result = deepcopy(settings)
    lan = result["lan"] = {**(result.get("lan") or {})}
    before = {key: lan.get(key, False) for key, value in PANEL.items() if lan.get(key) != value}
    lan.update(PANEL)
    return result, before


def close_panel(settings, before):
    return restore(settings, before, "lan", PANEL)


def summary(before, after):
    """What changes, in words: lines for the terminal."""
    lines = []
    for part in PARTS:
        old, new = _by_id(before.get(part)), _by_id(after.get(part))
        counts = [
            (len(new.keys() - old.keys()), "added"),
            (sum(1 for key in new.keys() & old.keys() if new[key] != old[key]), "updated"),
            (len(old.keys() - new.keys()), "removed"),
        ]
        words = ", ".join(f"{count} {what}" for count, what in counts if count)
        if words:
            lines.append(f"{part}: {words}")
    for part, name in (("display", "display"), ("lan", "network")):
        old, new = before.get(part) or {}, after.get(part) or {}
        changed = sorted(key for key in old.keys() | new.keys() if old.get(key) != new.get(key))
        if changed:
            lines.append(f"{name}: " + ", ".join(changed))
    return lines
