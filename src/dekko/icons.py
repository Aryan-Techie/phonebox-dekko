"""The picture of each shortcut: a file of yours, the app's own icon read from this computer, or a drawn tile.

No icon ships with Dekko. They are read when you install and stay between your computer and your phone.
"""
import base64
import re
import subprocess
import tempfile
from pathlib import Path

from .computer import computer
from .config import ConfigError, TILE_COLOURS, tiles

SIZE = 168          # px: sharp on a phone, small in the settings
PICTURE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}
FILE_TYPES = {*PICTURE_TYPES, *computer.ICON_FILES}      # what the helper reads
MAX_PICTURE = 200 * 1024
# the drawings made for app tiles, in the order the settings page and docs/CONFIGURATION.md show them
TILE_GLYPHS = ("message chat mail globe terminal code notes calendar tasks music photos folder pen book sliders cloud chart camera home "
               "heart pin bag game feather bolt rocket timer server keyboard undo redo save copy cut join").split()
USUAL_GLYPHS = {"path": "folder", "run": "bolt", "shortcut": "bolt", "keys": "keyboard"}      # for what has no icon of its own


def data_uri(path):
    kind = PICTURE_TYPES.get(path.suffix.lower())
    if not kind:
        raise ConfigError(f"{path}: icons can be PNG, JPEG or WebP.")
    content = path.read_bytes()
    if len(content) > MAX_PICTURE:
        raise ConfigError(f"{path} is {len(content) // 1024} KB. Use a square picture of about 200 px, under {MAX_PICTURE // 1024} KB.")
    return f"data:{kind};base64,{base64.b64encode(content).decode()}"


def tile(item):
    look = {"colors": item["colours"] or TILE_COLOURS}
    drawing = item["glyph"] or next((name for kind, name in USUAL_GLYPHS.items() if kind in item), None)
    if drawing:
        look["glyph"] = drawing
    else:
        look["letter"] = item["name"][0].upper()
    return look


def own_icon(item):
    """What the helper reads the icon of when the user chose none: the app, or the file or folder."""
    if item["glyph"]:
        return None
    return str(Path(item["path"]).expanduser()) if "path" in item else item.get("app")


def own_file(item, folder):
    """The picture in the icons folder that has the shortcut's name, or its id: "GitHub.png" for "GitHub"."""
    names = {item["name"].casefold(), item["id"]}
    return next((path for path in icon_files(folder) if path.stem.casefold() in names), None)


def icon_files(folder):
    found = sorted(folder.iterdir()) if folder and folder.is_dir() else []
    return [path for path in found if path.suffix.lower() in FILE_TYPES and not path.name.startswith(".")]


def small(helper, source):
    """The picture as the page needs it: cut to its visible edge and SIZE px wide. None when it cannot be read."""
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder) / "icon.png"
        try:
            done = subprocess.run([*helper, "icon", str(source), str(out), str(SIZE)], capture_output=True, timeout=60)
        except subprocess.TimeoutExpired:
            return None
        good = done.returncode == 0 and out.is_file() and out.stat().st_size <= MAX_PICTURE      # not scaled down, where the tool for it is missing
        return data_uri(out) if good else None


def picture(item, helper=None, say=print, folder=None):
    """What the page needs to draw one shortcut. Without `helper` (the demo) an app gets a drawn tile."""
    shown = {"id": item["id"], "name": item["name"], **({"keys": True} if item.get("keys") else {})}
    path = Path(item["icon"]).expanduser().absolute() if item["icon"] else own_file(item, folder)
    if path:
        if not path.is_file():
            raise ConfigError(f"The icon of “{item['name']}” is missing: {path}")
        if path.suffix.lower() not in FILE_TYPES:
            raise ConfigError(f"{path}: icons can be PNG, {computer.ICON_FILES[0][1:].upper()}, JPEG or WebP.")
        icon = small(helper, path) if helper else data_uri(path)
        if not icon:
            if path.suffix.lower() in PICTURE_TYPES:
                data_uri(path)      # says so when it is too large
            raise ConfigError(f"The icon of “{item['name']}” cannot be read: {path}")
        return {**shown, "icon": icon}
    if helper and own_icon(item):
        icon = small(helper, own_icon(item))
        if icon:
            return {**shown, "icon": icon}
        if "app" in item:
            say(f"There is no app called “{item['app']}” on this {computer.NAME}. “{item['name']}” gets a drawn tile and will not open anything.")
    if helper and "path" in item and not Path(item["path"]).expanduser().exists():
        say(f"There is nothing at {item['path']}. “{item['name']}” will not open anything.")
    return {**shown, **tile(item)}


def check_glyphs(config):
    known = set(re.findall(r"^  '?([\w-]+)'?: '", (Path(__file__).resolve().parents[2] / "pages/shared/glyphs.js").read_text(encoding="utf-8"), re.M))
    for item in tiles(config):
        if item["glyph"] and item["glyph"] not in known:
            raise ConfigError(f"“{item['name']}”: there is no glyph “{item['glyph']}”. See docs/CONFIGURATION.md for the list.")


def pictures(config, helper=None, say=print, folder=None):
    check_glyphs(config)
    used = {own_file(item, folder) for item in tiles(config)}
    for path in icon_files(folder):
        if path not in used:
            say(f"icons/{path.name} has the name of no shortcut and is not used.")
    return drawn(config, lambda item: picture(item, helper, say, folder))


def drawn(config, one):
    """The tiles of every page with `one(item)` in place of each: {"grid": [...], "dock": [...], "more": [{"id", "name", "grid", "dock"}, ...]}."""
    def page(shown):
        return {part: shown[part] and [one(item) for item in shown[part]] for part in ("grid", "dock")}
    return {**page(config["shortcuts"]), "more": [{"id": more["id"], "name": more["name"], **page(more)} for more in config["shortcuts"]["more"]]}


def overview(config, folder):
    """One line for each shortcut: where its picture comes from."""
    lines = []
    for item in tiles(config):
        own = own_file(item, folder)
        source = item["icon"] or (f"icons/{own.name}" if own else "a drawing" if tile(item).get("glyph") else "the app's own" if "app" in item else "its first letter")
        lines.append(f"  {item['name']:<20} {source}")
    return lines
