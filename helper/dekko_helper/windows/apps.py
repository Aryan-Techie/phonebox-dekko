"""Apps as Windows knows them: what the Start menu shows, each with an id of its own."""
import json
import ntpath
import os
import re
import subprocess
import winreg
from ctypes import byref, c_void_p, c_wchar_p
from ctypes import wintypes as w

from ..common import STATE, swap
from .api import Com, function, guid, key, start

CHROMIUM = ("chrome", "msedge", "brave", "vivaldi", "opera", "chromium", "helium", "thorium")
KNOWN = STATE / "apps.json"      # every app that was there the last time: asking the Start menu takes a fifth of a second, too long for a tap
ALL_APPS = guid("1e87508d-89c2-42f0-8a7e-645a0f50ca58")
ITEM, ITEM2, ITEMS = guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), "7e9fb0d3-919f-4307-ab2e-9b1860310c93", guid("70629033-e363-4a28-a567-0db78006e6d7")
LIST = guid("94f60519-2850-4924-aa5a-d15e84868039")
ID, TARGET = key("9f4c2855-9f79-4b39-a8d0-e1d42de1d5f3", 5), key("b9b4b3fc-2b51-4a42-b5d8-324146afcf25", 2)
NOT_APPS = (".url", ".htm", ".html", ".txt", ".pdf", ".chm", ".rtf", ".md", ".ini", ".xml")
_item = function("shell32", "SHCreateItemFromParsingName", w.LONG, c_wchar_p, c_void_p, c_void_p, c_void_p)


def item(place):
    """What Windows' shell knows by this name: a file, a folder, or `shell:AppsFolder\\` and the id of an app."""
    start()
    found = c_void_p()
    return Com(found.value) if _item(place, None, byref(ITEM), byref(found)) == 0 else None


def is_program(id):
    """The id of an app without one of its own is where its program is."""
    return "\\" in id


class App:
    def __init__(self, id, name, target):
        self.id, self.name, self.names, self.target = id, name, [name], target or ""

    def is_shown(self):
        return not self.target.lower().endswith(NOT_APPS) and not self.target.lower().startswith(("http:", "https:")) and not re.search(r"\b(uninstall|deinstall)", self.name, re.I)

    @property
    def key(self):
        """A name that is the same on every computer: "spotify.exe", or "Microsoft.WindowsCalculator" for one from the Store."""
        family = re.fullmatch(r"(.+)_[a-z0-9]{13}!.+", self.id)
        return family[1].lower() if family else ntpath.basename(self.target).lower()

    def owns(self, kind):
        return bool(kind) and kind.lower() == (self.target if is_program(self.id) else self.id).lower()

    def start(self):
        os.chdir(os.path.expanduser("~"))
        try:
            os.startfile(self.place)
        except OSError:      # it was installed anew since
            app = _fitting(self.name, _look_at_all())
            os.startfile((app or self).place)

    @property
    def place(self):
        """What Windows' shell knows it by."""
        return self.target if os.path.isabs(self.id) else "shell:AppsFolder\\" + self.id


def everything():
    """Every app in the Start menu."""
    start()
    folder = c_void_p()
    if function("shell32", "SHGetKnownFolderItem", w.LONG, c_void_p, w.DWORD, w.HANDLE, c_void_p, c_void_p)(byref(ALL_APPS), 0, None, byref(ITEM), byref(folder)):
        return
    items = Com(folder.value).object(3, None, byref(LIST), byref(ITEMS))
    one = _next(items)
    while one:
        yield _app(one)
        one = _next(items)


def _next(items):
    found, count = c_void_p(), w.ULONG()
    items.do(3, w.ULONG(1), byref(found), byref(count))
    return Com(found.value) if count.value else None


def _app(one):
    values = one.other(ITEM2)

    def text(which):
        try:
            return values.text(17, byref(which))
        except OSError:
            return ""
    return App(text(ID) or one.text(5, w.DWORD(0x80018001)), one.text(5, w.DWORD(0)), text(TARGET))


def name_of(id):
    """What an app is called in the Start menu, by its id."""
    one = item("shell:AppsFolder\\" + id)
    return one.text(5, w.DWORD(0)) if one else ""


def _look_at_all():
    found = list(everything())
    if KNOWN.parent.is_dir():
        new = KNOWN.with_suffix(f".{os.getpid()}")
        new.write_text(json.dumps([[app.id, app.name, app.target] for app in found]), encoding="utf-8")
        swap(new, KNOWN)
    return found


def _seen_before():
    try:
        return [App(*one) for one in json.loads(KNOWN.read_text(encoding="utf-8"))]
    except (OSError, ValueError, TypeError):
        return []


def known():
    """Every app that was there the last time somebody looked."""
    return _seen_before() or _look_at_all()


def find(wanted):
    """An app by the path of a program, its id, its name, or its program's name, in that order."""
    path = os.path.expandvars(os.path.expanduser(wanted))
    if os.path.isabs(path):
        if not os.path.isfile(path) or not path.lower().endswith((".exe", ".lnk")):
            return None
        return next((app for app in known() if app.target.lower() == path.lower()), None) or App(path, ntpath.splitext(ntpath.basename(path))[0], path)
    return by_name(wanted)


def by_name(wanted):
    """The same, but never by a path: for a name that came from somebody else."""
    if not wanted:
        return None
    return _fitting(wanted, _seen_before()) or _fitting(wanted, _look_at_all())      # it may have been installed since


def _fitting(wanted, found):
    name = wanted.casefold()
    for fits in (lambda app: app.id.casefold() == name, lambda app: app.name.casefold() == name and app.is_shown(), lambda app: app.name.casefold() == name,
                 lambda app: app.key in (name, name + ".exe")):
        app = next(filter(fits, found), None)
        if app:
            return app
    return None


# ---- websites

def is_chromium(program):
    return ntpath.basename(program).lower().startswith(CHROMIUM)


def _value(root, place, name=""):
    try:
        with winreg.OpenKey(root, place) as entry:
            return winreg.QueryValueEx(entry, name)[0]
    except OSError:
        return ""


def browser(name="default"):
    """The program of the browser called so in config.json. "default" is the one Windows opens links with."""
    if name != "default":
        app = find(name)
        return app.target if app else ""
    kind = _value(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice", "ProgId")
    command = _value(winreg.HKEY_CLASSES_ROOT, rf"{kind}\shell\open\command") if kind else ""
    program = re.match(r'"([^"]+)"|(\S+)', command)
    return (program[1] or program[2]) if program else ""


def open_site(site):
    """A Chromium browser shows the site in a window of its own, without tabs or bars; any other opens a tab."""
    program = browser(site["browser"])
    if not os.path.isfile(program):
        return os.startfile(site["url"])
    subprocess.Popen([program, ("--app=" if is_chromium(program) else "") + site["url"]], cwd=os.path.expanduser("~"), close_fds=True)


def _shortened(name, most):
    """Windows allows an id 64 letters, so Chromium takes the middle out of a part that is too long."""
    return name if len(name) <= most else name[:most // 2] + name[len(name) - (most + 1) // 2:]


def site_owns(site, kind):
    """Whether a window with this id shows the site. Chromium makes the id of the browser's own, the address it was opened
    with, and the profile if it is not the first: MSEdge.example.com_/reader."""
    kind = kind.lower()
    if site["match"]:
        return site["match"].lower() in kind.replace("_/", "/")
    address = re.sub(r"^https?://", "", site["url"]).split("?")[0].split("#")[0]
    host, _, path = address.partition("/")
    name = f"{host.split(':')[0]}_/{path}".lower()
    return any(f".{_shortened(name, (64 - parts + 1) // parts)}." in kind + "." for parts in (2, 3, 4))
