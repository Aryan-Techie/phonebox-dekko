"""What is different on Linux: tools in Python that only have to be copied, systemd user services, and .desktop files."""
import os
import shutil
import subprocess
import sys
from pathlib import Path

from .common import ROOT, SHARE, InstallError, copy_helper

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper.linux import apps, desktop, pictures, system, theme  # noqa: E402

NAME = "computer"
PYTHON = "/usr/bin/python3" if Path("/usr/bin/python3").exists() else shutil.which("python3") or sys.executable
PROGRAM = SHARE / "bin" / "dekko-linux"
HELPER = [str(PROGRAM)]
TASKS = SHARE / "lib" / "dekko_tasks.py"
CACHE = Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser() / "dekko"
UNITS_DIR = Path(os.environ.get("XDG_CONFIG_HOME") or "~/.config").expanduser() / "systemd" / "user"
PREFIX = "dekko-"
ICON_FILES = (".svg",)
DEFAULTS = {
    "browsers": ["default"],
    "theme": "desktop",
    "wallpaper": True,
    "recorder": {"folder": "~/Videos"},
    "controls": {"screenshotFolder": "~/Pictures", "focusShortcut": "auto" if system.has_quiet() else None},
}
SCREENSHOTS = ("system",)
MAY_ASK = ""
TASKS_FROM = ("todoist", "notes")
THEMES = ("desktop",)
WALLPAPERS = True      # behind the pages, with the desktop's theme
EXTENSION = "gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Extensions.InstallRemoteExtension window-calls@domandoman.xyz"


def check(chosen):
    if sys.version_info < (3, 9):
        raise InstallError("Dekko needs Python 3.9 or later.")
    if not shutil.which("systemctl") or systemctl("show-environment").returncode:
        raise InstallError("Dekko runs as a systemd user service, and systemctl --user does not answer here.")
    if chosen["recorder"]["enabled"] and not system.has_recorder():
        raise InstallError("Screen recording needs gpu-screen-recorder or wf-recorder. Install one, or set recorder.enabled to false in config.json.")
    hints = []
    if not shutil.which("pactl"):
        hints.append("Sound outputs and volume need pactl. It is in the package pulseaudio-utils, or libpulse on Arch.")
    if not shutil.which("playerctl"):
        hints.append("PhoneBox reads and steers music with playerctl. Install the package playerctl for the Music page.")
    if not pictures.magick():
        hints.append("Install ImageMagick for sharper icons, covers of any size, and your wallpaper behind the pages.")
    if "GNOME" in os.environ.get("XDG_CURRENT_DESKTOP", "").split(":") and not desktop.find():
        hints.append(f"GNOME tells no other program which apps run. For the dots, and a tap that brings a window to the front, add its extension Window Calls. This lets GNOME ask you:\n{EXTENSION}")
    return hints


def keys_need():
    """What has to be there for PhoneBox to press keys. GNOME and KDE don't let wtype."""
    tools = ["xdotool"]
    if os.environ.get("WAYLAND_DISPLAY"):
        tools = ["ydotool"] if {"GNOME", "KDE"} & set(os.environ.get("XDG_CURRENT_DESKTOP", "").split(":")) else ["wtype", "ydotool"]
    if not any(map(shutil.which, tools)):
        return f"PhoneBox presses the keys of a tile with {' or '.join(tools)}. How to add it: https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/CONFIGURATION.md#keys"


def open(what):      # the same word as on the Mac
    """Not waited for: without a desktop that has its own way, xdg-open lasts as long as the browser it starts."""
    try:
        subprocess.Popen(["xdg-open", str(what)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    except OSError:
        pass      # the address is in the terminal too


# what the first page shows, of the apps that are there: one of each group, the most likely first
USUAL = (("Mail", "org.mozilla.Thunderbird", "thunderbird", "org.gnome.Geary", "org.kde.kmail2", "org.gnome.Evolution"), ("Calendar", "org.gnome.Calendar", "org.kde.merkuro.calendar", "org.kde.korganizer"),
         ("Notes", "obsidian", "md.obsidian.Obsidian", "org.gnome.Notes", "typora"), ("Code", "code", "code-oss", "codium", "dev.zed.Zed", "cursor", "nvim"),
         ("Text Editor", "org.gnome.TextEditor", "org.kde.kate", "org.kde.kwrite", "org.x.editor", "xed", "org.xfce.mousepad", "pluma"), ("Spotify", "spotify", "com.spotify.Client"), ("Discord", "discord", "com.discordapp.Discord", "vesktop"),
         ("Telegram", "org.telegram.desktop"), ("Signal", "signal-desktop", "signal", "org.signal.Signal"), ("WhatsApp", "WhatsApp"), ("Photos", "org.gnome.Loupe", "org.kde.gwenview", "org.gnome.eog", "xviewer", "org.xfce.ristretto", "eom"),
         ("Writer", "libreoffice-writer"), ("mpv", "mpv"), ("VLC", "vlc"), ("Celluloid", "io.github.celluloid_player.Celluloid"), ("Rhythmbox", "org.gnome.Rhythmbox3", "rhythmbox"), ("GIMP", "gimp", "org.gimp.GIMP"), ("Steam", "steam", "com.valvesoftware.Steam"), ("Calculator", "org.gnome.Calculator", "org.kde.kcalc", "org.kde.kalk", "omacalc", "galculator", "mate-calc"),
         ("LocalSend", "LocalSend", "org.localsend.localsend_app"))

# what a desktop brings along, until the page has ENOUGH: a fresh one has few of those above
BESIDES = (("Calc", "libreoffice-calc"), ("Music", "org.kde.elisa", "org.gnome.Music"), ("Documents", "org.kde.okular", "org.gnome.Papers", "org.gnome.Evince", "xreader", "atril"),
           ("Software", "org.kde.discover", "org.gnome.Software", "mintinstall"), ("Settings", "systemsettings", "org.gnome.Settings", "cinnamon-settings", "xfce-settings-manager", "matecc"))
ENOUGH = 8


def first_config():
    """A start made of this computer's own apps: its terminal, files and browser in the dock, and what is well known above."""
    known = {app.id: app for app in apps.everything() if app.is_shown()}
    ask = lambda *words: (apps.output(words) or "").strip().removesuffix(".desktop").split(":")[0]      # noqa: E731
    browser, terminal = apps.browser(), apps.terminal()
    if terminal:
        known.setdefault(terminal.id, terminal)      # Mint's menu hides it
    dock = [("Terminal", terminal and terminal.id), ("Files", ask("xdg-mime", "query", "default", "inode/directory")), ("Browser", browser and browser.id)]
    usual, besides = ([(name, next(id for id in ids if id in known)) for name, *ids in group if known.keys() & set(ids)] for group in (USUAL, BESIDES))
    grid = usual + besides[:max(0, ENOUGH - len(usual))]
    shortcuts = {part: [{"name": name, "app": id} for name, id in items if id in known] for part, items in (("grid", grid[:12]), ("dock", dock))}
    if len(shortcuts["grid"]) < 4:      # few of those: then what there is
        taken = {item["app"] for items in shortcuts.values() for item in items}
        dull = {"Development", "System", "Settings", "TerminalEmulator", "WebBrowser"}
        more = [app for app in known.values() if app.id not in taken and app.icon and app.values.get("Terminal") != "true" and not dull & set(app.values.get("Categories", "").split(";"))]
        shortcuts["grid"] += [{"name": app.name, "app": app.id} for app in more[:ENOUGH - len(shortcuts["grid"])]]
    names = [app.name for app in known.values()]
    for item in [*shortcuts["grid"], *shortcuts["dock"]]:      # by name where that is clear: it reads better in a file that is edited by hand
        if names.count(known[item["app"]].name) == 1 and known[item["app"]].is_shown():
            item["app"] = known[item["app"]].name
    return {"shortcuts": shortcuts, "tasks": {"enabled": False}, "meetings": {"enabled": False}, "recorder": {"enabled": False}}


def ways():
    """As the desktop tells its programs. A computer that speaks plain C has been told nothing."""
    said = next(filter(None, map(os.environ.get, ("LC_ALL", "LC_MESSAGES", "LANG"))), "C").split(".")[0].split("@")[0]
    if said in ("C", "POSIX"):
        return None, None
    try:
        done = subprocess.run(["locale", "t_fmt"], capture_output=True, text=True, timeout=5)
        time = "" if done.stderr else done.stdout.strip()      # it complains about a language that is not installed, and answers as plain C would
    except (OSError, subprocess.TimeoutExpired):
        time = ""
    return said.replace("_", "-"), not any(sign in time for sign in ("%r", "%I", "%l", "%p")) if time else None


def colours():
    """The desktop's own theme, or None."""
    return theme.read()


def wallpaper():
    """The desktop's wallpaper as the phone gets it, or None."""
    path, _ = theme.wallpaper()
    return pictures.wallpaper(path) if path else None


def installed_apps():
    return [{"name": name} for name in sorted({app.name for app in apps.everything() if app.is_shown()}, key=str.casefold)]


# ---- the tools

def tap(words):      # PhoneBox itself turns ~ into the home folder; no space, so no quoting
    return "~/.local/share/dekko/bin/dekko-linux", words


def task(words, part="tasks"):
    return PYTHON, f"~/.local/share/dekko/lib/dekko_{part}.py {words}"


def build_tools(chosen, dry_run):
    """Nothing to build: the helper is Python. It is started by a file of two lines, so that Python keeps it compiled."""
    target = CACHE if dry_run else SHARE
    shutil.rmtree(target / "lib" / "dekko_linux", ignore_errors=True)      # what 1.7 and before called it
    copy_helper(target / "lib", "linux")
    helper = target / PROGRAM.relative_to(SHARE)
    helper.parent.mkdir(parents=True, exist_ok=True)
    helper.write_text(f"#!{PYTHON} -IS\nimport sys\nsys.path.insert(0, {str(target / 'lib')!r})\nfrom dekko_helper.main import main\nmain(sys.argv[1:])\n")
    helper.chmod(0o755)
    return [str(helper)]


# ---- systemd

def wanted_agents(chosen):
    agents = {"watcher": f'"{PROGRAM}" watch'}
    if chosen["tasks"]["enabled"]:
        agents["tasks"] = f'"{PYTHON}" "{TASKS}" watch'
    if chosen["stopwatch"]["enabled"]:
        agents["stopwatch"] = f'"{PYTHON}" "{TASKS.with_name("dekko_stopwatch.py")}" watch'
    return agents


def systemctl(*words):
    return subprocess.run(["systemctl", "--user", *words], capture_output=True, text=True)


def place_of(name):
    return UNITS_DIR / f"{PREFIX}{name}.service"


def start_agents(chosen):
    stop_agents()
    UNITS_DIR.mkdir(parents=True, exist_ok=True)
    (SHARE / "state").mkdir(parents=True, exist_ok=True)
    names = wanted_agents(chosen)
    for name, command in names.items():
        log = SHARE / "state" / f"{name}.log"
        log.write_text("")      # one install, one log: it never grows old
        place_of(name).write_text(f"""[Unit]
Description=Dekko: {name}

[Service]
ExecStart={command}
Restart=on-failure
RestartSec=30
Slice=background.slice
StandardError=append:{log}

[Install]
WantedBy=default.target
""")
    systemctl("daemon-reload")
    for name in names:
        done = systemctl("enable", str(place_of(name)))      # by its path: systemd may look for its files elsewhere than this terminal
        if not done.returncode:
            done = systemctl("start", place_of(name).name)
        if done.returncode:
            raise InstallError(f"systemd did not start {place_of(name).name}: {done.stderr.strip()}")


def our_agents():
    return sorted(place.stem[len(PREFIX):] for place in UNITS_DIR.glob(PREFIX + "*.service"))


def is_running(name):
    return systemctl("is-active", "--quiet", place_of(name).name).returncode == 0


def end_recording():
    """Saves the film of a recorder that runs."""
    now = system.recording()
    if now:
        system.stop_recording(*now)


def stop_agents():
    names = our_agents()
    for name in names:
        systemctl("disable", "--now", place_of(name).name)
        place_of(name).unlink()
    if names:
        systemctl("daemon-reload")
