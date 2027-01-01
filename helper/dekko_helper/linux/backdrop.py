"""Which picture a desktop has on the screen. Each keeps that among its own settings, so each is read in its own way: GNOME,
Budgie, Cinnamon, MATE, KDE Plasma, Xfce and LXQt. Hyprland, Sway and niri have none; there the program that shows it is asked, or
pywal, which makes a theme of a picture and says which one it was."""
import ast
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import unquote

from . import processes
from .apps import data_folders
from .programs import is_desktop, output

GSETTINGS = (      # of which desktops, where, and the picture
    (("X-Cinnamon", "Cinnamon"), "org.cinnamon.desktop.background", "picture-uri"),
    (("MATE",), "org.mate.background", "picture-filename"),
    (("GNOME", "Unity", "Budgie", "Pantheon"), "org.gnome.desktop.background", "picture-uri"),
)
KINDS = (".jpg", ".jpeg", ".png", ".webp", ".svg", ".jxl", ".avif")
WIDE = 1280      # of several sizes of a picture the phone gets the smallest that is as wide
AGAIN = 60      # seconds until a picture is looked for again that was not there
SOON = 10      # and until a program is asked again that writes down nowhere that it shows another one


def config():
    return Path(os.environ.get("XDG_CONFIG_HOME") or "~/.config").expanduser()


def _file(text):
    """The picture that is meant: by its address or its path, by the folder with its sizes, or the first one of a slide show."""
    if not text:
        return None
    path = Path(unquote(text[len("file://"):]) if text.startswith("file://") else text.replace("${prefix}", "/usr")).expanduser()
    if path.is_dir():
        return _of_sizes(path)
    if path.suffix == ".xml":
        path = _of_a_show(path)
    return path if path and path.is_file() else None


def _best(sizes):
    """From [(width, height, path)]: lying, and the smallest that is wide enough, else the largest."""
    return min(sizes, key=lambda size: (size[0] < size[1], size[0] < WIDE, abs(size[0] - WIDE), size[1]), default=(None,))[-1]


def _of_a_show(path):
    from xml.etree import ElementTree      # few need it, and it is large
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

def groups(path):
    """{("Containments", "1"): {name: value}} of a file with settings."""
    found, now = {}, {}
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return found
    for line in text.splitlines():
        if line.startswith("["):
            now = found.setdefault(tuple(re.findall(r"\[([^\]]*)\]", line)), {})
        elif "=" in line:
            name, _, value = line.partition("=")
            now[name.strip()] = value.strip()
    return found


def _is_dark():
    colour = re.findall(r"\d+", groups(config() / "kdeglobals").get(("Colors:Window",), {}).get("BackgroundNormal", ""))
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
    found, now = groups(config() / "plasma-org.kde.plasma.desktop-appletsrc"), groups(config() / "kactivitymanagerdrc").get(("main",), {}).get("currentActivity")
    # a panel looks the same, but belongs to no activity
    desks = [(values["activityId"] != now, values.get("lastScreen") != "0", name) for name, values in found.items()
             if len(name) == 2 and name[0] == "Containments" and values.get("activityId") and values.get("wallpaperplugin")]
    if not desks:
        return None
    name = min(desks)[-1]
    plugin = found[name]["wallpaperplugin"]
    picture = found.get((*name, "Wallpaper", plugin, "General"), {}).get("Image")
    return _file(picture) if picture or plugin != "org.kde.image" else _of_the_look()


def _of_the_look():
    """Nobody has chosen one, so it is the one that came with the look."""
    look = groups(config() / "kdeglobals").get(("KDE",), {}).get("LookAndFeelPackage") or "org.kde.breeze.desktop"
    for folder in data_folders():
        name = groups(folder / "plasma/look-and-feel" / look / "contents/defaults").get(("Wallpaper",), {}).get("Image")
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
    said = groups(config() / "pcmanfm-qt/lxqt/settings.conf").get(("Desktop",), {})
    return _file(said.get("Wallpaper")) if said.get("WallpaperMode") != "none" else None


def _pywal():
    try:
        return _file(json.loads(_wal().read_text(encoding="utf-8")).get("wallpaper"))
    except (OSError, ValueError, AttributeError, TypeError):
        return None


def _wal():
    return Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser() / "wal/colors.json"


# ---- Hyprland, Sway, niri and others: a program of one's own choice shows it there

def _by_a_program():
    runs = processes.running("swaybg", "awww-daemon", "swww-daemon", "hyprpaper")
    found = []
    if "swaybg" in runs:      # Sway starts it, too
        words = processes.words(runs["swaybg"])
        found += [after if word in ("-i", "--image") else word.partition("=")[2] for word, after in zip(words, words[1:]) if word in ("-i", "--image") or word.startswith("--image=")]
    for name in ("awww", "swww"):
        if name + "-daemon" in runs:
            found += re.findall(r"displaying: image: (.+)$", output([name, "query"]) or "", re.M)
    if "hyprpaper" in runs:      # "DP-1 = picture", and since 0.8 "DP-1: picture"
        found += re.findall(r"^\S*?(?: =|:) (/.+)$", output(["hyprctl", "hyprpaper", "listactive"]) or "", re.M) + _of_hyprpaper()
    return next(filter(None, map(_file, found)), None)


def _of_hyprpaper():
    """The pictures in its settings: `wallpaper = screen,picture`, or since 0.8 a block with a `path`."""
    try:
        text = (config() / "hypr/hyprpaper.conf").read_text(encoding="utf-8", errors="replace")
    except OSError:
        return []
    text = re.sub(r"(?<!#)#(?!#).*", "", text)
    values = {**os.environ, **dict(re.findall(r"^\s*\$(\w+)\s*=\s*(.*?)\s*$", text, re.M))}
    found = re.findall(r"^\s*wallpaper\s*=[^,\n]*,\s*(?:contain:|tile:)?(.*?)\s*$", text, re.M)
    found += [path for block in re.findall(r"^\s*wallpaper\s*\{(.*?)\}", text, re.M | re.S) for path in re.findall(r"^\s*path\s*=\s*(.*?)\s*$", block, re.M)]
    for _ in range(5):      # one may be made of others
        found = [re.sub(r"\$(\w+)", lambda name: values.get(name[1], name[0]), path) for path in found]
    return found


# ----

def _own():
    """How to ask the desktop itself, or None where it has no wallpaper of its own."""
    for name, ask in (("KDE", _plasma), ("XFCE", _xfce), ("LXQt", _lxqt)):
        if is_desktop(name):
            return ask
    return next((lambda: _by_gsettings(schema, key) for desktops, schema, key in GSETTINGS if is_desktop(*desktops)), None)


def _stamps():
    """Of the files these settings are in: as long as none of them changes, nobody has to be asked."""
    files = [config() / name for name in ("dconf/user", "plasma-org.kde.plasma.desktop-appletsrc", "kactivitymanagerdrc", "kdeglobals", "xfce4/xfconf/xfce-perchannel-xml/xfce4-desktop.xml",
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
    now, stamps = time.monotonic(), _stamps()
    if stamps != _known.get("stamps") or now > _known["until"]:
        ask = _own()
        path = ask() if ask else _by_a_program() or _pywal()
        _known.update(stamps=stamps, path=path, until=now + (SOON if not ask else AGAIN if not path else float("inf")))
    return _known["path"]
