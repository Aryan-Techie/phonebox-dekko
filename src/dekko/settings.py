"""What Dekko adds to PhoneBox's settings, and how it is added and taken out again.

Everything Dekko owns has an id that starts with "dekko-". Nothing here talks to PhoneBox: these are plain functions on
the settings document, so the tests can check that everything else stays exactly as it was.
"""
from copy import deepcopy

PREFIX = "dekko-"
SHARE = "~/.local/share/dekko"           # PhoneBox itself turns ~ into the home folder; no space, so no quoting
HELPER = f"{SHARE}/bin/dekko-mac"
TASKS = f"{SHARE}/lib/dekko_tasks.py"

PAGE_TITLES = {"tasks": ("Tasks", "✅"), "shortcuts": ("Shortcuts", "📱"), "music": ("Music", "🎵")}
NUMBER = {"min": 1, "max": 999999, "step": 1}      # a task, a meeting or a sound output, named by its number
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
}


def wanted(config, pages):
    """The pages, shortcuts and rules Dekko needs for this config."""
    return {
        "pages": [_page(name, pages[name]) for name in PAGE_TITLES if name in pages],
        "shortcuts": list(_shortcuts(config)),
        "rules": list(_rules(config)),
    }


def _page(name, html):
    title, icon = PAGE_TITLES[name]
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
            "options": {"html": html, "transparent": True, "swipe": True},
            "appearance": {"radius": 0, "padding": 0},
        }],
    }


def _shortcut(name, label, cmd, args=None, value=None):
    item = {"id": PREFIX + name, "label": "Dekko: " + label, "icon": "📱", "cmd": cmd}
    if args:
        item["args"] = args
    if value:
        item["value"] = value
    return item


def _shortcuts(config):
    for item in config["shortcuts"]["grid"] + config["shortcuts"]["dock"]:
        yield _shortcut("open-" + item["id"], "open " + item["name"], HELPER, "open " + item["id"])
        yield _shortcut("close-" + item["id"], "close " + item["name"], HELPER, "close " + item["id"])

    yield _shortcut("volume", "volume", HELPER, "volume {value}", {"min": 0, "max": 100, "step": 1})
    yield _shortcut("mute", "mute", "builtin:mute")
    yield _shortcut("previous", "previous song", HELPER, "media prev")
    yield _shortcut("play", "play or pause", HELPER, "media playpause")
    yield _shortcut("next", "next song", HELPER, "media next")
    yield _shortcut("seek", "seek", HELPER, "seek {value}", {"min": 0, "max": 36000000, "step": 1})
    if config["music"]["lyrics"]:
        yield _shortcut("lyrics", "lyrics open or closed", HELPER, "lyrics {value}", {"min": 0, "max": 1, "step": 1})

    yield _shortcut("output", "sound output", HELPER, "output {value}", NUMBER)
    yield _shortcut("refresh", "send sound outputs again", HELPER, "refresh")
    yield _shortcut("screenshot", "screenshot", HELPER, "screenshot")
    yield _shortcut("screenshots-folder", "screenshots folder", HELPER, "screenshots-folder")
    yield _shortcut("lock", "lock", "builtin:lock")
    yield _shortcut("screen-saver", "screen saver", HELPER, "screen-saver")
    yield _shortcut("screens-off", "screens off", "builtin:monitor-off")
    yield _shortcut("sleep", "sleep", HELPER, "sleep")
    if config["controls"]["focusShortcut"]:
        yield _shortcut("dnd", "Do Not Disturb", HELPER, "dnd")
    if config["recorder"]["enabled"]:
        yield _shortcut("record", "record the screen", HELPER, "record")
    if config["meetings"]["enabled"]:
        yield _shortcut("join", "join a meeting", HELPER, "join {value}", NUMBER)

    if config["tasks"]["enabled"]:
        python = "/usr/bin/python3"
        yield _shortcut("task-sync", "sync tasks", python, f"{TASKS} sync")
        yield _shortcut("task-done", "complete a task", python, f"{TASKS} done {{value}}", NUMBER)
        yield _shortcut("task-open", "open a task", python, f"{TASKS} open {{value}}", NUMBER)
        for move in TASK_MOVES:
            yield _shortcut("task-" + move, "task to " + move, python, f"{TASKS} {move} {{value}}", NUMBER)


def _rules(config):
    def rule(name, title, page, priority):
        return {
            "id": PREFIX + name, "name": "Dekko: " + title, "enabled": True, "when": "push", "match": PREFIX + name,
            "then": "goto", "page": PREFIX + page, "whileActive": True, "priority": priority, "forSec": 0, "cooldownMin": 0,
            "countdownSec": 0, "sound": False,
        }
    if config["standby"]["onLock"]:
        yield rule("locked", "Standby while the Mac is locked", "shortcuts", 9)
    if config["music"]["openPage"]:
        yield rule("music", "Music page while music plays", "music", 6)


# ---- adding and removing

def is_ours(item):
    return isinstance(item, dict) and str(item.get("id", "")).startswith(PREFIX)


def _overlay(old, new):
    """`new` laid over `old`: fields only PhoneBox knows about stay, so a second install finds nothing to change."""
    if isinstance(old, dict) and isinstance(new, dict):
        return {**old, **{key: _overlay(old.get(key), value) for key, value in new.items()}}
    if isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        return [_overlay(a, b) for a, b in zip(old, new)]
    return deepcopy(new)


def apply(settings, want):
    """A copy of the settings with Dekko's items added or brought up to date. Other items are not touched or moved."""
    result = deepcopy(settings)
    for part, items in want.items():
        current = result.get(part) or []
        ours = {item["id"]: item for item in current if is_ours(item)}
        merged = []
        for item in items:
            old = ours.get(item["id"])
            new = _overlay(old, item) if old else deepcopy(item)
            if old and "enabled" in old:
                new["enabled"] = old["enabled"]         # switched off in PhoneBox stays off
            merged.append(new)
        first = next((i for i, item in enumerate(current) if is_ours(item)), None)
        others = [item for item in current if not is_ours(item)]
        at = len(others) if first is None else sum(1 for item in current[:first] if not is_ours(item))
        result[part] = others[:at] + merged + others[at:]
    return result


def remove(settings):
    """A copy of the settings without Dekko's items, and without a home page that pointed at one of them."""
    result = deepcopy(settings)
    for part in ("pages", "shortcuts", "rules"):
        if part in result:
            result[part] = [item for item in result[part] or [] if not is_ours(item)]
    for holder in [result.get("display"), *(result.get("phones") or [])]:
        if isinstance(holder, dict) and str(holder.get("homePage") or "").startswith(PREFIX):
            holder["homePage"] = None
    return result


def recommend(settings):
    """(settings with the recommended display values, the values they had before)"""
    result = deepcopy(settings)
    display = result.setdefault("display", {})
    before = {key: display.get(key) for key in RECOMMENDED if display.get(key) != RECOMMENDED[key]}
    display.update(RECOMMENDED)
    return result, before


def restore(settings, before):
    """Puts back display values that are still what `recommend` made them. One changed since then stays."""
    result = deepcopy(settings)
    display = result.setdefault("display", {})
    for key, value in before.items():
        if display.get(key) == RECOMMENDED.get(key):
            display[key] = value
    return result


def summary(before, after):
    """What changes, in words: lines for the terminal."""
    lines = []
    for part in ("pages", "shortcuts", "rules"):
        old = {item["id"]: item for item in before.get(part) or [] if is_ours(item)}
        new = {item["id"]: item for item in after.get(part) or [] if is_ours(item)}
        counts = [
            (len(new.keys() - old.keys()), "added"),
            (sum(1 for key in new.keys() & old.keys() if new[key] != old[key]), "updated"),
            (len(old.keys() - new.keys()), "removed"),
        ]
        words = ", ".join(f"{count} {what}" for count, what in counts if count)
        if words:
            lines.append(f"{part}: {words}")
    old, new = before.get("display") or {}, after.get("display") or {}
    changed = sorted(key for key in old.keys() | new.keys() if old.get(key) != new.get(key))
    if changed:
        lines.append("display: " + ", ".join(changed))
    return lines
