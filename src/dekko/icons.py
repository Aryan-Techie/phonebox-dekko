"""The picture of each shortcut: the app's own icon read from this Mac, a file of yours, or a drawn tile.

No icon ships with Dekko. They are read when you install and stay between your Mac and your phone.
"""
import base64
import re
import subprocess
import tempfile
from pathlib import Path

from .config import ConfigError, TILE_COLOURS

SIZE = 168          # px: sharp on a phone, small in the settings
PICTURE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}
MAX_PICTURE = 200 * 1024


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
    if item["glyph"]:
        look["glyph"] = item["glyph"]
    else:
        look["letter"] = item["name"][0].upper()
    return look


def picture(item, helper=None, say=print):
    """What the page needs to draw one shortcut. Without `helper` (the demo) an app gets a drawn tile."""
    shown = {"id": item["id"], "name": item["name"]}
    if item["icon"]:
        path = Path(item["icon"]).expanduser()
        if not path.is_file():
            raise ConfigError(f"The icon of “{item['name']}” is missing: {path}")
        return {**shown, "icon": data_uri(path)}
    if "app" in item and helper and not item["glyph"]:
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "icon.png"
            done = subprocess.run([str(helper), "icon", item["app"], str(out), str(SIZE)], capture_output=True, text=True)
            if done.returncode == 0 and out.is_file():
                return {**shown, "icon": data_uri(out)}
        say(f"There is no app called “{item['app']}” on this Mac. “{item['name']}” gets a drawn tile and will not open anything.")
    return {**shown, **tile(item)}


def pictures(config, helper=None, say=print):
    known = set(re.findall(r"^  '?([\w-]+)'?: '", (Path(__file__).resolve().parents[2] / "pages/shared/glyphs.js").read_text(encoding="utf-8"), re.M))
    for item in config["shortcuts"]["grid"] + config["shortcuts"]["dock"]:
        if item["glyph"] and item["glyph"] not in known:
            raise ConfigError(f"“{item['name']}”: there is no glyph “{item['glyph']}”. See docs/CONFIGURATION.md for the list.")
    return {part: [picture(item, helper, say) for item in config["shortcuts"][part]] for part in ("grid", "dock")}
