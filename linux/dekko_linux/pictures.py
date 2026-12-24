"""Two pictures: an icon for the Shortcuts page, and the cover of the song that plays.

ImageMagick does both well. Without it, icons are drawn by what desktops have anyway, and a cover is sent as it is when
it is small enough.
"""
import base64
import json
import os
import re
import shutil
import subprocess
import tempfile
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

from . import apps
from .common import first, output

MOST_BYTES = 46_000      # PhoneBox takes 64 KB per value, and as text a picture grows by a third


def magick():
    return first(["magick"], ["convert"])


def _run(words, data=None):
    try:
        done = subprocess.run(words, input=data, capture_output=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return done.stdout if done.returncode == 0 else None


# ---- icons

def _theme():
    """The desktop's icon theme and what it builds on, last the one every app installs into."""
    name = (output(["gsettings", "get", "org.gnome.desktop.interface", "icon-theme"]) or "").strip().strip("'")
    themes, waiting = [], [name]
    while waiting:
        name = waiting.pop(0)
        if not name or name in themes or "/" in name:
            continue
        themes.append(name)
        for folder in _icon_folders():
            index = folder / name / "index.theme"
            if index.is_file():
                more = re.search(r"^Inherits=(.*)$", index.read_text(errors="replace"), re.M)
                waiting += more[1].split(",") if more else []
                break
    return [name for name in themes if name != "hicolor"] + ["hicolor"]


def _icon_folders():
    return [Path("~/.icons").expanduser(), *(folder / "icons" for folder in apps.data_folders())]


def _size(path):
    """The size a file in an icon theme is drawn for. A drawing in lines (SVG) fits any."""
    if path.suffix == ".svg":
        return 512
    sizes = [int(size) for part in path.parts for size in re.findall(r"^(\d+)(?:x\d+)?(?:@\d)?$", part)]
    return max(sizes, default=48)


def find_icon(name):
    if not name:
        return None
    if name.startswith("/"):
        return Path(name) if os.path.isfile(name) else None
    name = re.sub(r"\.(png|svg|xpm)$", "", name)
    for theme in _theme():
        found = [path for folder in _icon_folders() for pattern in (f"*/*/{name}", f"*/{name}") for ending in (".svg", ".png")
                 for path in (folder / theme).glob(pattern + ending) if "symbolic" not in path.parts]
        found = [path for path in found if _size(path) >= 48]
        if found:
            return min(found, key=lambda path: (abs(_size(path) - 512)))
    for folder in apps.data_folders():
        for ending in (".svg", ".png", ".xpm"):
            path = folder / "pixmaps" / (name + ending)
            if path.is_file():
                return path
    return None


def icon(source, out, size):
    """The icon of an app, or a picture file, as a PNG cut to its visible edge."""
    path = Path(source).expanduser()
    if not (source.startswith(("/", "~")) and path.suffix in (".png", ".svg", ".jpg", ".jpeg", ".webp") and path.is_file()):
        app = apps.find(source)
        path = find_icon(app.icon) if app else None
    if not path:
        return False
    with tempfile.TemporaryDirectory() as folder:
        big = Path(folder) / "big.png"
        if path.suffix == ".svg" and first(["rsvg-convert"]):
            _run(["rsvg-convert", "-w", "512", "-h", "512", "--keep-aspect-ratio", "-o", str(big), str(path)])
        if magick():
            _cut(big if big.is_file() else path, out, size)
        elif not big.is_file():
            _run(["gdk-pixbuf-thumbnailer", "-s", str(size), str(path), str(big)])
        if not out.is_file():
            if big.is_file():
                shutil.copyfile(big, out)
            elif path.suffix == ".png":
                shutil.copyfile(path, out)
    return out.is_file()


def _cut(path, out, size):
    """Icons carry an empty border of different widths. Solid pixels only: a soft shadow does not count as the icon."""
    square = ["-background", "none", str(path) + ("[0]" if path.suffix != ".svg" else ""), "-resize", "512x512", "-gravity", "center", "-extent", "512x512"]
    box = re.fullmatch(rb"(\d+)x(\d+)\+(\d+)\+(\d+)", (_run([*magick(), *square, "-alpha", "extract", "-threshold", "78%", "-format", "%@", "info:"]) or b"").strip())
    if not box:
        return
    width, height, left, top = map(int, box.groups())
    side = max(width, height)
    if not side:
        return
    place = f"{side}x{side}{(2 * left + width - side) // 2:+d}{(2 * top + height - side) // 2:+d}"
    _run([*magick(), *square, "-gravity", "northwest", "-crop", place, "+repage", "-extent", f"{side}x{side}", "-resize", f"{size}x{size}", "-strip", "PNG32:" + str(out)])


# ---- covers

def cover(data):
    """A cover as a square JPEG in a data address, small enough for a push. Video stills lose their sides."""
    for size, quality in ((600, 80), (520, 75), (440, 70), (360, 65), (240, 60)):
        if magick():
            small = _run([*magick(), "-", "-resize", f"{size}x{size}^>", "-gravity", "center", "-extent", _square(data, size), "-strip", "-quality", str(quality), "jpeg:-"], data)
        elif first(["ffmpeg"]):
            small = _run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-vf", rf"crop=min(iw\,ih):min(iw\,ih),scale={size}:-1", "-frames:v", "1", "-q:v", str((100 - quality) // 5),
                          "-f", "image2", "-c:v", "mjpeg", "pipe:1"], data)
        else:
            small = data if data.startswith((b"\xff\xd8\xff", b"\x89PNG")) else None
        if not small:
            return None
        if len(small) <= MOST_BYTES:
            kind = "png" if small.startswith(b"\x89PNG") else "jpeg"
            return f"data:image/{kind};base64,{base64.b64encode(small).decode()}"
    return None


def _square(data, size):
    """The square to cut out, never larger than the picture is."""
    sides = re.fullmatch(rb"(\d+) (\d+)", (_run([*magick(), "-", "-format", "%w %h", "info:"], data) or b"").strip())
    side = min(size, *map(int, sides.groups())) if sides else size
    return f"{side}x{side}"


def _plain(text):
    text = re.sub(r"\s*[\(\[][^\)\]]*(official|video|audio|lyric|visuali[sz]er|remaster|live|hd|4k|from)[^\)\]]*[\)\]]", "", text, flags=re.I)
    return "".join(letter for letter in unicodedata.normalize("NFKD", text).casefold() if letter.isalnum())


def search_cover(title, artist, length, country):
    """The real cover from Apple's song search. Off unless music.coverSearch names a country."""
    wanted, by = _plain(title), _plain(re.split("[,&]", artist)[0])
    if not wanted or not by:
        return None
    words = urllib.parse.urlencode({"term": f"{title} {artist}", "entity": "song", "limit": 15, "country": country})
    try:
        with urllib.request.urlopen("https://itunes.apple.com/search?" + words, timeout=10) as answer:
            songs = json.load(answer)["results"]
    except (OSError, ValueError, KeyError):
        return None
    best, points = None, 2      # the title has to fit, and then the artist or the length: a title alone finds covers of covers
    for song in songs:
        name, singer = _plain(song.get("trackName") or ""), _plain(song.get("artistName") or "")
        if not song.get("artworkUrl100") or not name or not (name.startswith(wanted) or wanted.startswith(name)):
            continue
        now = (2 if name == wanted else 1) + (3 if singer and (by in singer or singer in by) else 0) \
            + (2 if length and abs((song.get("trackTimeMillis") or -1e9) - length) < 4000 else 0)
        if now > points:
            best, points = song["artworkUrl100"], now
    return best and best.replace("100x100bb", "600x600bb")
