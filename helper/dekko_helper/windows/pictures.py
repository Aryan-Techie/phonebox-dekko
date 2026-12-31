"""Three pictures: an icon for the Shortcuts page, the cover of the song that plays, and the desktop's wallpaper. Windows itself
reads, scales and writes them, so any kind of picture it can show will do."""
import base64
import ctypes
import os
from ctypes import byref, c_void_p
from ctypes import wintypes as w

from . import apps
from .api import GUID, Com, create, function, guid

MOST_BYTES = 46_000      # PhoneBox takes 64 KB per value, and as text a picture grows by a third
KINDS = (".png", ".jpg", ".jpeg", ".webp", ".ico", ".bmp", ".gif")
MAKER = ("cacaf262-9370-4615-a13b-9f5539da4c0a", "ec5ec8a9-c395-4314-9c77-54d7a935ff70")
MELTED, PLAIN, NO_ALPHA = (guid("6fddc324-4e03-4bfe-b185-3d77768dc9" + end) for end in ("10", "0f", "0c"))      # colours times alpha; colours and alpha; colours
PNG, JPEG = guid("1b7cfaf4-713f-473c-bbcd-6137425faeaf"), guid("19e4a5aa-5662-4fc5-a0c0-1758028e1057")
SMOOTH = 4      # how it scales: the best way it has
_stream = function("shlwapi", "SHCreateMemStream", c_void_p, c_void_p, w.UINT)


class SIZE(ctypes.Structure):
    _fields_ = [("wide", w.LONG), ("high", w.LONG)]


class Picture:
    """Its pixels in memory, four bytes each, blue first, already times their alpha."""

    def __init__(self, wide, high, pixels):
        self.wide, self.high, self.pixels = wide, high, pixels

    @classmethod
    def of(cls, maker, source):
        same = maker.object(10)
        same.do(8, source, byref(MELTED), w.DWORD(0), None, ctypes.c_double(0), w.DWORD(0))
        wide, high = w.UINT(), w.UINT()
        same.do(3, byref(wide), byref(high))
        pixels = ctypes.create_string_buffer(wide.value * high.value * 4)
        same.do(7, None, w.UINT(wide.value * 4), w.UINT(len(pixels)), pixels)
        return cls(wide.value, high.value, pixels.raw)

    def cut(self, left, top, side):
        """A square of it. What lies outside is empty."""
        rows, empty = [], bytes(4)
        for y in range(top, top + side):
            if 0 <= y < self.high:
                a, b = max(left, 0), min(left + side, self.wide)
                rows.append(empty * (a - left) + self.pixels[(y * self.wide + a) * 4:(y * self.wide + b) * 4] + empty * (left + side - b))
            else:
                rows.append(empty * side)
        return Picture(side, side, b"".join(rows))

    def solid(self):
        """(left, top, width, height) of what can be seen. Icons carry an empty border of different widths, and a soft shadow
        does not count as the icon."""
        alpha, wide = self.pixels[3::4], self.wide
        rows = [y for y in range(self.high) if max(alpha[y * wide:(y + 1) * wide]) > 198]
        columns = [x for x in range(wide) if max(alpha[x::wide]) > 198]
        return (columns[0], rows[0], columns[-1] - columns[0] + 1, rows[-1] - rows[0] + 1) if rows else None

    def file(self, maker, size, kind, quality=None, high=None):
        """As a PNG or JPEG, `size` pixels wide, and as high unless something else is said."""
        high = high or size
        here = maker.object(20, w.UINT(self.wide), w.UINT(self.high), byref(MELTED), w.UINT(self.wide * 4), w.UINT(len(self.pixels)), ctypes.c_char_p(self.pixels))
        small = maker.object(11)
        small.do(8, here, w.UINT(size), w.UINT(high), w.DWORD(SMOOTH))
        format = NO_ALPHA if kind is JPEG else PLAIN
        ready = maker.object(10)
        ready.do(8, small, byref(format), w.DWORD(0), None, ctypes.c_double(0), w.DWORD(0))
        out, writer, frame, options = Com(_stream(None, 0)), maker.object(8, byref(kind), None), c_void_p(), c_void_p()
        writer.do(3, out, w.DWORD(2))
        writer.do(10, byref(frame), byref(options))
        frame, options = Com(frame.value), Com(options.value)
        if quality:
            options.do(4, w.ULONG(1), byref(OPTION(0, 4, 0, 0, "ImageQuality")), byref(NUMBER(4, 0, 0, 0, quality / 100)))
        frame.do(3, options)
        frame.do(4, w.UINT(size), w.UINT(high))
        frame.do(6, byref(GUID.from_buffer_copy(format)))
        frame.do(11, ready, None)
        frame.do(12)
        writer.do(11)
        length = out.get(5, ctypes.c_ulonglong, ctypes.c_longlong(0), w.DWORD(2))
        out.do(5, ctypes.c_longlong(0), w.DWORD(0), None)
        data = ctypes.create_string_buffer(length)
        out.do(3, data, w.ULONG(length), None)
        return data.raw


class OPTION(ctypes.Structure):
    _fields_ = [("type", w.DWORD), ("kind", w.WORD), ("_", w.WORD), ("hint", w.DWORD), ("name", w.LPCWSTR), ("class", GUID)]


class NUMBER(ctypes.Structure):
    _fields_ = [("kind", w.WORD), ("_", w.WORD), ("__", w.WORD), ("___", w.WORD), ("value", ctypes.c_float), ("____", ctypes.c_ulonglong)]


def _read(maker, reader):
    """The largest picture in a file. An .ico holds several."""
    frames = [reader.object(13, w.UINT(i)) for i in range(reader.get(12, w.UINT))]

    def wide(frame):
        a, b = w.UINT(), w.UINT()
        frame.do(3, byref(a), byref(b))
        return a.value
    return Picture.of(maker, max(frames, key=wide))


# ---- icons

def _of_shell(maker, place):
    """What the desktop and the Start menu show for it."""
    item = apps.item(place)
    if not item:
        return None
    handle = item.other("bcc18b79-ba16-442f-80c4-8a59c30c463b").get(3, w.HBITMAP, SIZE(256, 256), w.DWORD(4))
    try:
        return Picture.of(maker, maker.object(21, w.HBITMAP(handle), None, w.DWORD(1)))
    finally:
        function("gdi32", "DeleteObject", w.BOOL, w.HGDIOBJ)(handle)


def icon(source, out, size):
    """The icon of an app, a file or a folder, or a picture, as a PNG cut to its visible edge."""
    try:
        maker, path = create(*MAKER, 1), os.path.expandvars(os.path.expanduser(source))
        there = os.path.isabs(path) and os.path.exists(path)
        if there and path.lower().endswith(KINDS):
            picture = _read(maker, maker.object(3, path, None, w.DWORD(0x80000000), w.DWORD(0)))
        elif there and not path.lower().endswith((".exe", ".lnk")):
            picture = _of_shell(maker, os.path.normpath(path))
        else:
            app = apps.find(source)
            picture = app and _of_shell(maker, app.place)
        edge = picture and picture.solid()
        if not edge:
            return False
        left, top, wide, high = edge
        side = max(wide, high)
        out.write_bytes(picture.cut(left + (wide - side) // 2, top + (high - side) // 2, side).file(maker, size, PNG))
        return True
    except OSError:
        return False


# ---- covers

def cover(data):
    """A cover as a square JPEG in a data address, small enough for a push. Video stills lose their sides."""
    try:
        maker, kept = create(*MAKER, 1), ctypes.create_string_buffer(data, len(data))
        picture = _read(maker, maker.object(4, Com(_stream(kept, len(data))), None, w.DWORD(0)))
        side = min(picture.wide, picture.high)
        square = picture.cut((picture.wide - side) // 2, (picture.high - side) // 2, side)
        for size, quality in ((600, 80), (520, 75), (440, 70), (360, 65), (240, 60)):
            small = square.file(maker, min(size, side), JPEG, quality)
            if len(small) <= MOST_BYTES:
                return "data:image/jpeg;base64," + base64.b64encode(small).decode()
    except OSError:
        pass
    return None


# ---- the wallpaper

STEPS = ((60, 1280), (45, 1280), (40, 1120), (38, 960), (36, 800), (34, 640))      # quality and longer side, the best first: it lies dimmed behind the page


def _fits(wide, high, side):
    """Its size when the longer side is no longer than that."""
    part = min(1, side / max(wide, high))
    return max(1, round(wide * part)), max(1, round(high * part))


def wallpaper(path):
    """The desktop's picture in a data address, small enough for a push, or None."""
    try:
        maker = create(*MAKER, 1)
        frame, wide, high = maker.object(3, str(path), None, w.DWORD(0x80000000), w.DWORD(0)).object(13, w.UINT(0)), w.UINT(), w.UINT()
        frame.do(3, byref(wide), byref(high))
        less = maker.object(11)      # small at once: a photograph has a hundred million bytes otherwise
        less.do(8, frame, *map(w.UINT, _fits(wide.value, high.value, STEPS[0][1])), w.DWORD(SMOOTH))
        picture = Picture.of(maker, less)
        for quality, side in STEPS:
            across, down = _fits(picture.wide, picture.high, side)
            small = picture.file(maker, across, JPEG, quality, down)
            if len(small) <= MOST_BYTES:
                return "data:image/jpeg;base64," + base64.b64encode(small).decode()
    except OSError:
        pass
    return None
