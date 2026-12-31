"""Three pictures: an icon for the Shortcuts page, the cover of the song that plays, and the desktop's wallpaper.

ImageMagick does all of them well. Without it, icons are drawn by what desktops have anyway, and a cover is sent as it is when
it is small enough.
"""
import base64
import hashlib
import os
import re
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from . import apps
from .backdrop import config, groups
from .programs import first, is_desktop, output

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

def _own_theme():
    """What Cinnamon, MATE, Xfce and KDE keep in a place of their own. Not all of them tell GNOME's setting, which others read."""
    if is_desktop("KDE"):
        return next(filter(None, (groups(config() / name).get(("Icons",), {}).get("Theme") for name in ("kdeglobals", "kdedefaults/kdeglobals"))), "breeze")
    if is_desktop("XFCE"):
        return output(["xfconf-query", "-c", "xsettings", "-p", "/Net/IconThemeName"])
    schema = "org.cinnamon.desktop.interface" if is_desktop("X-Cinnamon", "Cinnamon") else "org.mate.interface" if is_desktop("MATE") else ""
    return schema and output(["gsettings", "get", schema, "icon-theme"])


def _theme():
    """The desktop's icon theme and what it builds on, last the one every app installs into."""
    names = _own_theme(), output(["gsettings", "get", "org.gnome.desktop.interface", "icon-theme"])
    themes, waiting = [], [(name or "").strip().strip("'") for name in names]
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
    if not _is_picture(data):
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
            return _address(small)
    return None


def _square(data, size):
    """The square to cut out, never larger than the picture is."""
    sides = re.fullmatch(rb"(\d+) (\d+)", (_run([*magick(), "-", "-format", "%w %h", "info:"], data) or b"").strip())
    return "{0}x{0}".format(min(size, *map(int, sides.groups())) if sides else size)


def _is_picture(data):
    return data.startswith((b"\xff\xd8\xff", b"\x89PNG", b"GIF8", b"BM")) or data[8:12] == b"WEBP"


def _address(data):
    kind = "png" if data.startswith(b"\x89PNG") else "webp" if data[8:12] == b"WEBP" else "jpeg"
    return f"data:image/{kind};base64,{base64.b64encode(data).decode()}"


# ---- the wallpaper

FILMS = (".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi")
STEPS = ((74, 1280), (56, 1280), (46, 1120), (44, 960), (42, 800), (36, 640))      # quality and longer side, the best first: it lies dimmed behind the page
MORE_PICTURES = (b"\xff\x0a", b"\0\0\0\x0cJXL ")      # what a desktop can show and no web page of the phone's has to
_made = {}      # the last few: people go back and forth between themes, and a theme puts a new copy of its picture there every time


def wallpaper(path):
    """The desktop's picture in a data address, small enough for a push. Of a film it is the first picture. None when there
    is nothing here that can make a picture smaller."""
    data = None
    if path.suffix.lower() in FILMS:
        data = first(["ffmpeg"]) and _run(["ffmpeg", "-v", "error", "-i", str(path), "-frames:v", "1", "-f", "image2", "-c:v", "png", "pipe:1"])
    elif path.suffix.lower() == ".svg":
        data = _drawn(path)
    elif path.stat().st_size < 80_000_000:
        data = path.read_bytes()
    if not data or not (_is_picture(data) or data.startswith(MORE_PICTURES) or data[4:12] in (b"ftypavif", b"ftypheic")):
        return None
    name = hashlib.blake2b(data).digest()
    if name not in _made:
        small = _smaller(data)
        if not small:
            return None
        while len(_made) >= 12:
            _made.pop(next(iter(_made)))
        _made[name] = small
    return _made[name]


def _drawn(path):
    """A picture made of lines, as Debian's are. Not every ImageMagick can draw one, so it is asked last."""
    side = str(STEPS[0][1])
    with tempfile.TemporaryDirectory(prefix="dekko-") as folder:
        out = Path(folder, "drawn.png")
        for words in (["rsvg-convert", "-w", side, "--keep-aspect-ratio", str(path), "-o", str(out)], ["gdk-pixbuf-thumbnailer", "-s", side, str(path), str(out)],
                      [*(magick() or ["magick"]), "-background", "none", str(path), "-resize", f"{side}x{side}", f"png:{out}"]):
            if first(words[:1]):
                _run(words)
            if out.is_file():
                return out.read_bytes()
    return None


def _smaller(data):
    """In every size at once, because somebody just changed the desktop and is looking. The best one that a push can hold."""
    with tempfile.TemporaryDirectory(prefix="dekko-") as folder:
        for make in (_with_ffmpeg, _with_magick):      # the first reads the picture only once, the second knows more kinds
            make(data, folder)
            for step in range(len(STEPS)):
                try:
                    small = Path(folder, str(step)).read_bytes()
                except OSError:
                    continue
                if _is_picture(small) and len(small) <= MOST_BYTES:
                    return _address(small)
    return None


def _with_ffmpeg(data, folder):
    if first(["ffmpeg"]):
        sizes = [["-map", "0:v", "-vf", f"scale='min({side},iw)':'min({side},ih)':force_original_aspect_ratio=decrease", "-frames:v", "1", "-c:v", "libwebp", "-q:v", str(quality), "-compression_level", "2",
                  "-f", "webp", f"{folder}/{step}"] for step, (quality, side) in enumerate(STEPS)]
        _run(["ffmpeg", "-v", "error", "-y", "-i", "pipe:0", *(word for size in sizes for word in size)], data)


def _with_magick(data, folder):
    most = STEPS[0][1]
    small = magick() and _run([*magick(), "-define", f"jpeg:size={2 * most}x{2 * most}", "-[0]", "-auto-orient", "-sample", f"{2 * most}x{2 * most}>", "-resize", f"{most}x{most}>", "-strip", "-depth", "8", "ppm:-"], data)
    if not small:
        return

    def make(step):
        quality, side = STEPS[step]
        for kind in ("webp", "jpeg"):      # not every ImageMagick writes WebP
            if _run([*magick(), "ppm:-", "-resize", f"{side}x{side}>", "-quality", str(quality), f"{kind}:{folder}/{step}"], small) is not None:
                return
    with ThreadPoolExecutor(len(STEPS)) as pool:
        list(pool.map(make, range(len(STEPS))))
