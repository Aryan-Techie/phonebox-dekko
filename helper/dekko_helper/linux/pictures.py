"""Two pictures: an icon for the Shortcuts page, and the cover of the song that plays.

ImageMagick does both well. Without it, icons are drawn by what desktops have anyway, and a cover is sent as it is when
it is small enough.
"""
import base64
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from . import apps
from .programs import first, output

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
    """The size a file in an icon theme is drawn for, which its folder says: apps/48, 48x48/apps, 24@2x, scalable."""
    sizes = [int(size) for part in path.parts[-3:-1] for size in re.findall(r"^(\d+)(?:x\d+)?(?:@\dx?)?$", part)]
    return max(sizes, default=512 if path.suffix == ".svg" else 48)


def _drawings(theme, name):
    """The files a theme has under this name. A small one made of dots is too coarse; one made of lines (SVG) is not."""
    found = [path for folder in _icon_folders() for pattern in (f"*/*/{name}", f"*/{name}") for ending in (".svg", ".png")
             for path in (folder / theme).glob(pattern + ending)]
    return [path for path in found if "symbolic" not in path.parts and (path.suffix == ".svg" or _size(path) >= 48)]


def find_icon(name):
    if not name:
        return None
    if name.startswith("/"):
        return Path(name) if os.path.isfile(name) else None
    name = re.sub(r"\.(png|svg|xpm)$", "", name)
    found = [_drawings(theme, name) for theme in _theme()]
    # under the name of an app, KDE's theme also has a dark sign for the panel (status/24), which cannot be seen on a black page
    for best in ([[path for path in paths if "apps" in path.parts[-3:-1]] for paths in found], found):
        paths = next(filter(None, best), None)
        if paths:
            return min(paths, key=lambda path: abs(_size(path) - 512))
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
    """A cover as a square JPEG in a data address, small enough for a push. Video stills lose their sides. What is not one of
    the usual kinds of picture is left alone: ImageMagick would guess, and it also reads kinds that are more like programs."""
    if not data.startswith((b"\xff\xd8\xff", b"\x89PNG", b"GIF8", b"BM")) and data[8:12] != b"WEBP":
        return None
    for size, quality in ((600, 80), (520, 75), (440, 70), (360, 65), (240, 60)):
        if magick():
            small = _run([*magick(), "-", "-resize", f"{size}x{size}^>", "-gravity", "center", "-extent", _square(data, size), "-strip", "-quality", str(quality), "jpeg:-"], data)
        elif first(["ffmpeg"]):
            small = _run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-vf", rf"crop=min(iw\,ih):min(iw\,ih),scale={size}:-1", "-frames:v", "1", "-q:v", str((100 - quality) // 5),
                          "-f", "image2", "-c:v", "mjpeg", "pipe:1"], data)
        else:
            small = data if data.startswith((b"\xff\xd8\xff", b"\x89PNG")) else None      # the only kinds the page is told of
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
