"""Windows' accent colour, whether apps are light or dark, and the wallpaper, so that the phone can look the same."""
import os
import winreg
from pathlib import Path

CURRENT = r"Software\Microsoft\Windows\CurrentVersion"


def _value(place, name):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, place) as entry:
            return winreg.QueryValueEx(entry, name)[0]
    except OSError:
        return None


def wallpaper():
    """The file with the wallpaper and a stamp that changes whenever it does, or two times None. Windows keeps a copy of what it
    shows, in the size of the screen, also of a slide show or of its picture of the day; with several screens one for each. The
    picture itself may be of a kind nothing here can read, or gone."""
    chosen = _value(r"Control Panel\Desktop", "WallPaper")
    if not chosen:      # a plain colour
        return None, None
    copies, found = Path(os.environ["APPDATA"], r"Microsoft\Windows\Themes"), []
    for path in (copies / "TranscodedWallpaper", copies / "Transcoded_000", Path(chosen)):
        try:
            about = path.stat()
        except OSError:
            continue
        found.append((path.parent == copies, about.st_mtime_ns, about.st_size, path))
    if not found:
        return None, None
    *stamp, path = max(found)
    return path, (str(path), *stamp)


def stamp():
    """Changes whenever the colours do."""
    return _value(CURRENT + r"\Themes\Personalize", "AppsUseLightTheme"), _value(CURRENT + r"\Explorer\Accent", "AccentPalette")


def read():
    """Windows keeps the accent in seven shades, the lightest first. Its own apps use the second on dark and the fifth on light."""
    light, shades = stamp()
    colours = {"background": "#f3f3f3", "foreground": "#1b1b1b"} if light else {"background": "#000000", "foreground": "#ffffff"}
    if shades and len(shades) >= 28:
        at = 16 if light else 4
        colours["accent"] = "#" + shades[at:at + 3].hex()
    return colours
