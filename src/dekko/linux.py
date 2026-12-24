"""What is different on Linux: tools in Python that only have to be copied, systemd user services, and .desktop files."""
import os
import shutil
import subprocess
import sys
from pathlib import Path

from .common import ROOT, SHARE, InstallError, copy_file

sys.path.insert(0, str(ROOT / "linux"))
from dekko_linux import apps, pictures, system, theme  # noqa: E402

NAME = "computer"
PYTHON = "/usr/bin/python3" if Path("/usr/bin/python3").exists() else shutil.which("python3") or sys.executable
HELPER = SHARE / "bin" / "dekko-linux"
TASKS = SHARE / "lib" / "dekko_tasks.py"
CACHE = Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser() / "dekko"
UNITS_DIR = Path(os.environ.get("XDG_CONFIG_HOME") or "~/.config").expanduser() / "systemd" / "user"
PREFIX = "dekko-"
ICON_FILES = (".svg",)
DEFAULTS = {
    "browsers": ["default"],
    "theme": "desktop",
    "recorder": {"folder": "~/Videos"},
    "controls": {"screenshotFolder": "~/Pictures", "focusShortcut": "auto" if system.has_quiet() else None},
}
SCREENSHOTS = ("system",)
THEMES = ("desktop",)


def check(chosen):
    if sys.version_info < (3, 9):
        raise InstallError("Dekko needs Python 3.9 or later.")
    if not shutil.which("systemctl") or systemctl("show-environment").returncode:
        raise InstallError("Dekko runs as a systemd user service, and systemctl --user does not answer here.")
    if chosen["recorder"]["enabled"] and not system.recorder():
        raise InstallError("Screen recording needs gpu-screen-recorder or wf-recorder. Install one, or set recorder.enabled to false in config.json.")
    hints = []
    if not shutil.which("pactl"):
        hints.append("Sound outputs and volume need pactl. It is in the package pulseaudio-utils, or libpulse on Arch.")
    if not shutil.which("playerctl"):
        hints.append("PhoneBox reads and steers music with playerctl. Install the package playerctl for the Music page.")
    if not pictures.magick():
        hints.append("Install ImageMagick for sharper icons and for covers of any size.")
    return hints


def open(what):      # the same word as on the Mac
    subprocess.run(["xdg-open", str(what)], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def colours():
    """The desktop's own theme, or None."""
    return theme.read()


def installed_apps():
    return [{"name": name} for name in sorted({app.name for app in apps.everything() if app.is_shown()}, key=str.casefold)]


# ---- the tools

def build_tools(chosen, dry_run):
    """Nothing to build: the helper is Python. It is started by a file of two lines, so that Python keeps it compiled."""
    target = CACHE if dry_run else SHARE
    folder = target / "lib" / "dekko_linux"
    if folder.exists():
        shutil.rmtree(folder)
    for source in sorted((ROOT / "linux/dekko_linux").glob("*.py")):
        copy_file(source, folder / source.name)
    helper = target / HELPER.relative_to(SHARE)
    helper.parent.mkdir(parents=True, exist_ok=True)
    helper.write_text(f"#!{PYTHON} -IS\nimport sys\nsys.path.insert(0, {str(folder.parent)!r})\nfrom dekko_linux.main import main\nmain(sys.argv[1:])\n")
    helper.chmod(0o755)
    return helper


# ---- systemd

def wanted_agents(chosen):
    agents = {"watcher": f'"{HELPER}" watch'}
    if chosen["tasks"]["enabled"]:
        agents["tasks"] = f'"{PYTHON}" "{TASKS}" watch'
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
        done = systemctl("enable", "--now", place_of(name).name)
        if done.returncode:
            raise InstallError(f"systemd did not start {place_of(name).name}: {done.stderr.strip()}")


def our_agents():
    return sorted(place.stem[len(PREFIX):] for place in UNITS_DIR.glob(PREFIX + "*.service"))


def is_running(name):
    return systemctl("is-active", "--quiet", place_of(name).name).returncode == 0


def stop_agents():
    names = our_agents()
    for name in names:
        systemctl("disable", "--now", place_of(name).name)
        place_of(name).unlink()
    if names:
        systemctl("daemon-reload")
