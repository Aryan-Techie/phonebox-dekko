"""Windows' accent colour, and whether apps are light or dark, so that the phone can look the same."""
import winreg

CURRENT = r"Software\Microsoft\Windows\CurrentVersion"


def _value(place, name):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, place) as entry:
            return winreg.QueryValueEx(entry, name)[0]
    except OSError:
        return None


def wallpaper():
    """Not on Windows yet."""
    return None, None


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
