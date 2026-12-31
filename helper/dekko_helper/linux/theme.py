"""The desktop's colours and its wallpaper, so that the phone can wear them too.

Read from Omarchy's current theme, or from what pywal and wallust write. Any other tool can write the same small file:
~/.config/dekko/theme.json with "background", "foreground" and whichever of the other names it has. The wallpaper is the
picture ~/.config/dekko/wallpaper is or points to, Omarchy's, or the one the desktop says it has (backdrop.py).
"""
import json
import os
import re
from pathlib import Path

from . import backdrop

NAMES = ("background", "foreground", "accent", "red", "orange", "yellow", "green", "cyan", "purple")
# the sixteen colours of a terminal, where a theme names no others
TERMINAL = {"red": "color1", "green": "color2", "yellow": "color3", "accent": "color4", "purple": "color5", "cyan": "color6"}


def _state():
    return Path(os.environ.get("XDG_STATE_HOME") or "~/.local/state").expanduser()


def _places():
    state = _state()
    config = Path(os.environ.get("XDG_CONFIG_HOME") or "~/.config").expanduser()
    cache = Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser()
    return [Path("~/.config/dekko/theme.json").expanduser(), state / "omarchy/current/theme/colors.toml", config / "omarchy/current/theme/colors.toml",
            cache / "wal/colors.json", cache / "wallust/colors.json"]


def _values(path):
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".toml":
        return dict(re.findall(r'^\s*(\w+)\s*=\s*"([^"]*)"', text, re.M))
    found = json.loads(text)
    return {**found, **found.get("special", {}), **found.get("colors", {})}


def folders():
    """Where a change can happen. Omarchy puts a new folder in place of the old one, so the one above it counts too."""
    places = [path.parent for path in _places()]
    return [*places, *(folder.parent for folder in places if folder.name == "theme")]


def stamp():
    """Changes whenever the theme does."""
    return _stamp(_places())


def wallpaper():
    """The file with the wallpaper and a stamp that changes whenever it does, or two times None."""
    config = Path(os.environ.get("XDG_CONFIG_HOME") or "~/.config").expanduser()
    places = [Path("~/.config/dekko/wallpaper").expanduser(), _state() / "omarchy/current/background", config / "omarchy/current/background"]
    now = _stamp(places) or _stamp(filter(None, [backdrop.picture()]))
    return (Path(now[0]).resolve(), now) if now else (None, None)


def _stamp(places):
    for path in places:
        try:
            found = path.stat()
        except OSError:
            continue
        return str(path), found.st_mtime_ns, found.st_ino
    return None


def read():
    """The colours, or None when there are none to be found: then the phone keeps Dekko's own."""
    for path in _places():
        try:
            values = _values(path)
        except (OSError, ValueError, AttributeError):
            continue
        values.setdefault("purple", values.get("magenta"))
        chosen = {name: values.get(name) or values.get(TERMINAL.get(name)) for name in NAMES}
        chosen = {name: colour.lower() for name, colour in chosen.items() if isinstance(colour, str) and re.fullmatch("#[0-9a-fA-F]{6}", colour)}
        if {"background", "foreground"} <= chosen.keys():
            return chosen
    return None
