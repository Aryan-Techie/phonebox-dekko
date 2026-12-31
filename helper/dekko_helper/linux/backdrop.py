"""Which picture a desktop has on the screen. Each keeps that among its own settings, so each is read in its own way: GNOME,
Budgie, Cinnamon, MATE, KDE Plasma, Xfce and LXQt. pywal, which makes a theme of a picture, says which one it was."""
import ast
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree

from .apps import data_folders
from .programs import output

GSETTINGS = (      # of which desktops, where, and the picture
    (("X-Cinnamon", "Cinnamon"), "org.cinnamon.desktop.background", "picture-uri"),
    (("MATE",), "org.mate.background", "picture-filename"),
    (("GNOME", "Unity", "Budgie", "Pantheon"), "org.gnome.desktop.background", "picture-uri"),
)
KINDS = (".jpg", ".jpeg", ".png", ".webp", ".svg", ".jxl", ".avif")
WIDE = 1280      # of several sizes of a picture the phone gets the smallest that is as wide
AGAIN = 60      # seconds until a picture is looked for again that was not there


def _config():
    return Path(os.environ.get("XDG_CONFIG_HOME") or "~/.config").expanduser()


def _is(*names):
    return bool(set(names) & set(os.environ.get("XDG_CURRENT_DESKTOP", "").split(":")))


def _file(text):
    """The picture that is meant: by its address or its path, by the folder with its sizes, or the first one of a slide show."""
    if not text:
        return None
    path = Path(unquote(text[len("file://"):]) if text.startswith("file://") else text.replace("${prefix}", "/usr"))
    if path.is_dir():
        return _of_sizes(path)
    if path.suffix == ".xml":
        path = _of_a_show(path)
    return path if path and path.is_file() else None


def _best(sizes):
    """From [(width, height, path)]: lying, and the smallest that is wide enough, else the largest."""
    return min(sizes, key=lambda size: (size[0] < size[1], size[0] < WIDE, abs(size[0] - WIDE), size[1]), default=(None,))[-1]


def _of_a_show(path):
    try:
        file = ElementTree.parse(path).find(".//file")
        sizes = [(int(size.get("width")), int(size.get("height")), size.text) for size in file.iter("size")]
        return Path(_best(sizes) or file.text.strip())
    except (OSError, ElementTree.ParseError, AttributeError, TypeError, ValueError):
        return None


# ---- GNOME, Cinnamon, MATE

def _by_gsettings(schema, key):
    said = dict(re.findall(rf"^{re.escape(schema)} (\S+) (.*)$", output(["gsettings", "list-recursively", schema]) or "", re.M))

    def value(text):
        try:
            return str(ast.literal_eval(text))      # a text with quotes around it, as Python writes one
        except (ValueError, SyntaxError):
            return ""
    if value(said.get("picture-options", "")) == "none":
        return None
    dark = said.get("picture-uri-dark") if "prefer-dark" in (output(["gsettings", "get", "org.gnome.desktop.interface", "color-scheme"]) or "") else ""
    return _file(value(dark or "")) or _file(value(said.get(key, "")))


# ---- KDE Plasma

def _groups(path):
    """{("Containments", "1"): {name: value}} of a file with settings."""
    groups, now = {}, {}
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return groups
    for line in text.splitlines():
        if line.startswith("["):
            now = groups.setdefault(tuple(re.findall(r"\[([^\]]*)\]", line)), {})
        elif "=" in line:
            name, _, value = line.partition("=")
            now[name.strip()] = value.strip()
    return groups


def _is_dark():
    colour = re.findall(r"\d+", _groups(_config() / "kdeglobals").get(("Colors:Window",), {}).get("BackgroundNormal", ""))
    return len(colour) >= 3 and sum(map(int, colour[:3])) < 384


def _of_sizes(folder):
    """KDE keeps a picture in many sizes, some also for dark windows."""
    sizes = []
    for name in ("images_dark", "images") if _is_dark() else ("images",):
        for path in sorted((folder / "contents" / name).glob("*")):
            size = re.fullmatch(r"(\d+)x(\d+)", path.stem)
            if size and path.suffix.lower() in KINDS:
                sizes.append((int(size[1]), int(size[2]), path))
        if sizes:
            break
    return _best(sizes)


def _plasma():
    groups, now = _groups(_config() / "plasma-org.kde.plasma.desktop-appletsrc"), _groups(_config() / "kactivitymanagerdrc").get(("main",), {}).get("currentActivity")
    # a panel looks the same, but belongs to no activity
    desks = [(values["activityId"] != now, values.get("lastScreen") != "0", name) for name, values in groups.items()
             if len(name) == 2 and name[0] == "Containments" and values.get("activityId") and values.get("wallpaperplugin")]
    if not desks:
        return None
    name = min(desks)[-1]
    plugin = groups[name]["wallpaperplugin"]
    picture = groups.get((*name, "Wallpaper", plugin, "General"), {}).get("Image")
    return _file(picture) if picture or plugin != "org.kde.image" else _of_the_look()


def _of_the_look():
    """Nobody has chosen one, so it is the one that came with the look."""
    look = _groups(_config() / "kdeglobals").get(("KDE",), {}).get("LookAndFeelPackage") or "org.kde.breeze.desktop"
    for folder in data_folders():
        name = _groups(folder / "plasma/look-and-feel" / look / "contents/defaults").get(("Wallpaper",), {}).get("Image")
        for place in data_folders() if name else ():
            picture = _file(str(place / "wallpapers" / name))
            if picture:
                return picture
    return None


# ---- Xfce, LXQt, pywal

def _xfce():
    """One for each screen and workspace, also of screens that are gone, and what the system came with. The first that is there."""
    said = dict(re.findall(r"^(/backdrop/\S+)\s+(.*)$", output(["xfconf-query", "-c", "xfce4-desktop", "-lv"]) or "", re.M))
    chosen = sorted((name for name in said if name.endswith("/last-image")), key=lambda name: "/workspace" not in name)
    if chosen and said.get(chosen[0].replace("last-image", "image-style")) == "0":
        return None
    return next(filter(None, (_file(said[name]) for name in chosen)), None)


def _lxqt():
    said = _groups(_config() / "pcmanfm-qt/lxqt/settings.conf").get(("Desktop",), {})
    return _file(said.get("Wallpaper")) if said.get("WallpaperMode") != "none" else None


def _pywal():
    try:
        return _file(json.loads(_wal().read_text(encoding="utf-8")).get("wallpaper"))
    except (OSError, ValueError, AttributeError, TypeError):
        return None


def _wal():
    return Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser() / "wal/colors.json"


# ----

def _ask():
    if _is("KDE"):
        return _plasma()
    if _is("XFCE"):
        return _xfce()
    if _is("LXQt"):
        return _lxqt()
    for desktops, schema, key in GSETTINGS:
        if _is(*desktops):
            return _by_gsettings(schema, key)
    return _pywal()


def _stamps():
    """Of the files these settings are in: as long as none of them changes, nobody has to be asked."""
    files = [_config() / name for name in ("dconf/user", "plasma-org.kde.plasma.desktop-appletsrc", "kactivitymanagerdrc", "kdeglobals", "xfce4/xfconf/xfce-perchannel-xml/xfce4-desktop.xml",
                                         "pcmanfm-qt/lxqt/settings.conf")]
    found = []
    for path in (*files, _wal()):
        try:
            found.append(path.stat().st_mtime_ns)
        except OSError:
            found.append(None)
    return found


_known = {}


def picture():
    """The file, or None when this desktop has none or does not say. Asked every two seconds."""
    stamps = _stamps()
    if stamps != _known.get("stamps") or not _known["path"] and time.monotonic() > _known["until"]:
        _known.update(stamps=stamps, path=_ask(), until=time.monotonic() + AGAIN)
    return _known["path"]
