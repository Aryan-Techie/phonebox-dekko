"""Apps as Linux knows them: .desktop files."""
import os
import re
import shutil
from pathlib import Path

from .programs import first, launch, leave_overview, output, split

CHROMIUM = ("chromium", "chrome", "brave", "msedge", "microsoft-edge", "vivaldi", "opera", "helium", "thorium")
STARTERS = ("env", "sh", "bash", "flatpak", "snap", "gtk-launch", "uwsm-app", "uwsm", "xdg-terminal-exec", "python3", "python", "java", "electron", "gapplication")


def data_folders():
    home = os.environ.get("XDG_DATA_HOME") or "~/.local/share"
    shared = (os.environ.get("XDG_DATA_DIRS") or "/usr/local/share:/usr/share").split(":")
    more = ["~/.local/share/flatpak/exports/share", "/var/lib/flatpak/exports/share", "/var/lib/snapd/desktop"]
    return list(dict.fromkeys(Path(folder).expanduser() for folder in [home, *shared, *more] if folder))


class App:
    def __init__(self, path, id):
        self.path, self.id, self.values, group = path, id, {}, None
        for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("["):
                group = line.strip()
            elif group == "[Desktop Entry]" and "=" in line and not line.startswith("#"):
                key, _, value = line.partition("=")
                self.values.setdefault(key.strip(), value.strip())
        self.name = self.values.get("Name") or id
        self.icon = self.values.get("Icon") or ""
        self.command = [word for word in split(self.values.get("Exec", "").replace("\\\\", "\\")) if not re.fullmatch("%[a-zA-Z]|@@u?", word)]

    def is_shown(self):
        """Whether a menu would list it."""
        values, here = self.values, set(os.environ.get("XDG_CURRENT_DESKTOP", "").split(":"))
        only, never = (set(filter(None, values.get(key, "").split(";"))) for key in ("OnlyShowIn", "NotShowIn"))
        return "true" not in (values.get("NoDisplay"), values.get("Hidden")) and values.get("Type", "Application") == "Application" and bool(self.command) \
            and not (only and not only & here) and not never & here and bool(first([values.get("TryExec") or "sh"]))

    @property
    def program(self):
        """The name of what really runs, or "" when it is started by something that starts many things."""
        words = [word for word in self.command if "=" not in word]
        name = os.path.basename(words[0]) if words else ""
        return "" if name in STARTERS or name.startswith("omarchy-launch") else name

    @property
    def terminal_id(self):
        return "dekko." + re.sub("[^A-Za-z0-9]+", "-", self.id)

    def owns(self, kind):
        """Whether a window of this class (or app id) belongs to the app."""
        kind = kind.lower()
        web = re.match(r"[a-z]+-(.+)-(default|profile_\d+)$", self.values.get("StartupWMClass", "").lower())
        if web:      # a website kept as an app is named after the browser that shows it, which may have changed since
            return re.fullmatch(rf"[a-z-]+?-{re.escape(web[1])}-[a-z0-9_]+", kind) is not None
        names = {self.values.get("StartupWMClass", ""), self.id, self.id.rsplit(".", 1)[-1], self.program, self.terminal_id}
        return bool(kind) and kind in {name.lower() for name in names if name}

    @property
    def names(self):
        """What it is called in the computer's language, if it says so, and everywhere else."""
        languages = [*os.environ.get("LANGUAGE", "").split(":"), *(os.environ.get(name, "") for name in ("LC_ALL", "LC_MESSAGES", "LANG"))]
        language = re.split("[.@]", next(filter(None, languages), ""))[0]
        here = self.values.get(f"Name[{language}]") or self.values.get(f"Name[{language.split('_')[0]}]")
        return [here, self.name] if here else [self.name]

    def start(self):
        words = self.command
        if self.values.get("Terminal") == "true":
            words = _in_terminal(words, self.terminal_id)
        leave_overview()
        launch(words, self.id, self.values.get("Path"))


# how each terminal is told the name of its window and what to run: the name is how Dekko finds the window again
TERMINALS = (("ghostty", ["--class={}", "-e"]), ("alacritty", ["--class={}", "-e"]), ("kitty", ["--class={}"]), ("foot", ["--app-id={}"]), ("wezterm", ["start", "--class={}", "--"]),
             ("ptyxis", ["--"]), ("gnome-terminal", ["--"]), ("konsole", ["-e"]), ("xfce4-terminal", ["-x"]), ("mate-terminal", ["-x"]), ("xterm", ["-class", "{}", "-e"]))


TERMINAL_OF = {"X-Cinnamon": "org.cinnamon.desktop.default-applications.terminal", "MATE": "org.mate.applications-terminal"}      # their settings


def _terminal():
    """(what xdg-terminal-exec calls the desktop's own one, its program, how that starts something, whether the desktop itself
    said so). Where nothing says which one that is, it is the first there is."""
    chosen = (output(["xdg-terminal-exec", "--print-id"]) or "").strip().lower()
    setting = next(filter(None, map(TERMINAL_OF.get, os.environ.get("XDG_CURRENT_DESKTOP", "").split(":"))), None)
    own = setting and not chosen and (output(["gsettings", "get", setting, "exec"]) or "").strip().strip("'")
    there = [found for found in TERMINALS if first([found[0]])]
    debian = os.path.basename(os.path.realpath(shutil.which("x-terminal-emulator") or "-"))      # a name for the one to use
    for said in (chosen,) if chosen else (own, debian):
        for program, start in there if said else ():
            if program in said:
                return chosen, program, start, said == own
    return (chosen, *((None, None) if chosen or not there else there[0]), False)


def terminal():
    """The app a terminal opens with, or None."""
    chosen, program, _, own = _terminal()
    if chosen:
        return by_name(chosen.split(":")[0])
    all = [app for app in everything() if "TerminalEmulator" in app.values.get("Categories", "") and app.values.get("NoDisplay") != "true"]
    shown = {app.program: app for app in all if app.is_shown() or own and app.program == program}      # GNOME's hides elsewhere, also on Mint, whose own it is
    return next((shown[name] for name in (program, *(name for name, _ in TERMINALS)) if name in shown), None)


def _in_terminal(words, id):
    chosen, program, start, _ = _terminal()
    if program:
        return [program, *(part.format(id) for part in start), *words]
    return ["xdg-terminal-exec", f"--app-id={id}", "--", *words] if chosen else words


def everything():
    """Every app, the user's own files first: they stand in for the system's of the same name."""
    seen = set()
    for folder in data_folders():
        place = folder / "applications"
        for path in sorted(place.rglob("*.desktop")) if place.is_dir() else []:
            id = str(path.relative_to(place))[:-len(".desktop")].replace("/", "-")
            if id in seen:
                continue
            seen.add(id)
            try:
                app = App(path, id)
            except OSError:
                continue
            if app.values.get("Hidden") != "true":
                yield app


known = everything      # Windows has a list ready, because looking at all of them takes longer there


def find(wanted):
    """An app by the path of its .desktop file, its id, its name, or the program it starts, in that order."""
    if wanted.startswith(("/", "~")):
        path = Path(wanted).expanduser()
        return App(path, path.stem) if path.suffix == ".desktop" and path.is_file() else None
    return by_name(wanted)


def by_name(wanted):
    """The same, but never by a path: for a name that came from somebody else."""
    name = wanted.casefold()
    name = name[:-len(".desktop")] if name.endswith(".desktop") else name
    if not name:
        return None
    found = list(everything())
    for fits in (lambda app: app.id.casefold() == name,
                 lambda app: app.name.casefold() == name and app.is_shown(),
                 lambda app: name in (value.casefold() for key, value in app.values.items() if key.startswith("Name")),
                 lambda app: app.program.casefold() == name):
        app = next(filter(fits, found), None)
        if app:
            return app
    return None


# ---- websites

def is_chromium(app):
    return any(name in f"{app.id} {app.program}".lower() for name in CHROMIUM)


def browser(name="default"):
    """The browser called so in config.json. "default" is the desktop's own choice."""
    if name != "default":
        return find(name)
    app = find((output(["xdg-settings", "get", "default-web-browser"]) or "").strip() or "-")
    return app or next((other for other in everything() if is_chromium(other) and "WebBrowser" in other.values.get("Categories", "")), None)


def open_site(item):
    """A Chromium browser shows the site in a window of its own, without tabs or bars; any other opens a tab."""
    leave_overview()
    if item["browser"] == "default" and first(["omarchy-launch-webapp"]):      # its default browser is a script that chooses one
        return launch(["omarchy-launch-webapp", item["url"]], item["id"])
    app = browser(item["browser"])
    if app and is_chromium(app):
        launch([*app.command, f"--app={item['url']}"], item["id"])
    elif app:
        launch([*app.command, item["url"]], item["id"])
    else:
        launch(["xdg-open", item["url"]], item["id"])


def site_owns(item, kind):
    """Whether a window of this class shows the site. Chromium names it after the address it was opened with, such as
    chrome-example.com__reader-Default."""
    if item["match"]:
        return item["match"].replace("/", "_").lower() in kind.replace("__", "_").lower()
    address = re.sub(r"^https?://", "", item["url"]).split("?")[0].split("#")[0]
    host, _, path = address.partition("/")
    wanted, there = (re.sub("_+-", "-", text.lower()) for text in (f"-{host.split(':')[0]}__{path.replace('/', '_')}-", kind))      # on X11 it leaves out a line at the end
    return wanted in there
