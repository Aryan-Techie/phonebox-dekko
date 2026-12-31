"""What is different on a Mac: Swift tools built on the spot, LaunchAgents, and where apps are."""
import hashlib
import json
import os
import platform
import plistlib
import shutil
import signal
import subprocess
import time
from pathlib import Path

from .common import ROOT, SHARE, InstallError, copy_file

NAME = "Mac"
PYTHON = "/usr/bin/python3"
PROGRAM = SHARE / "bin" / "dekko-mac"
HELPER = [str(PROGRAM)]
MEETINGS = SHARE / "Dekko Meetings.app"
RECORDER = SHARE / "Dekko Recorder.app"
REMINDERS = SHARE / "Dekko Reminders.app"
CACHE = Path("~/Library/Caches/dekko").expanduser()      # tools built only to look: for a dry run and the settings page
AGENTS_DIR = Path("~/Library/LaunchAgents").expanduser()
LABEL = "io.github.aryan-techie.dekko."
APP_FOLDERS = ("/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities", "~/Applications")
BROWSERS = ("Google Chrome", "Brave Browser", "Microsoft Edge", "Vivaldi", "Helium", "Chromium", "Opera", "Safari")      # to start with; any other can be named
ICON_FILES = (".icns",)
DEFAULTS = {}
SCREENSHOTS = ("system", "macos")      # "macos" is what 1.0 called it
TASKS_FROM = ("todoist", "notes", "reminders")
THEMES = ()
WALLPAPERS = False
BREW = ("/opt/homebrew/bin", "/usr/local/bin")      # Homebrew's folders, which are not on the PATH of what a window starts
MAY_ASK = "If macOS asks whether PhoneBox may accept connections, allow it."


def check(chosen):
    version = int(platform.mac_ver()[0].split(".")[0] or 0)
    if platform.system() != "Darwin" or version < 14:
        raise InstallError("Dekko needs macOS 14 or later.")
    if chosen["recorder"]["enabled"] and version < 15:
        raise InstallError("Screen recording needs macOS 15. Set recorder.enabled to false in config.json.")
    if not shutil.which("swiftc"):
        raise InstallError("Dekko builds its Mac tools on your Mac and needs Apple's command line tools. Run: xcode-select --install")
    if not shutil.which("nowplaying-cli", path=os.pathsep.join([os.environ.get("PATH", ""), *BREW])):
        return ["PhoneBox hears only the apps Music and Spotify by itself. For music from a browser or any other app, run this in a terminal and restart PhoneBox: brew install nowplaying-cli"]
    return []


def keys_need():
    """What has to be there for PhoneBox to press keys."""
    return "For the tiles that press keys, macOS needs your yes: switch PhoneBoxAgent on in System Settings, Privacy & Security, Accessibility."


def open(what):      # the same word as in the terminal
    subprocess.run(["open", str(what)], check=False)


def first_config():
    """The example, with only those apps that are on this Mac, and a browser that is."""
    first, names = json.loads((ROOT / "config.example.json").read_text(encoding="utf-8")), {app["name"] for app in installed_apps()}
    del first["$comment"]
    first["shortcuts"] = {part: [item for item in items if item.get("app") in names] for part, items in first["shortcuts"].items()}
    first["browsers"] = [next((name for name in BROWSERS if name in names), "Safari")]
    return first


def ways():
    """macOS itself knows whether the user or the region chose 24 hours; the settings alone say only the first. 'j' is an hour as people there write it."""
    ask = "ObjC.import('Foundation'); $.NSLocale.preferredLanguages.objectAtIndex(0).js + ' ' + $.NSDateFormatter.dateFormatFromTemplateOptionsLocale('j', 0, $.NSLocale.currentLocale).js"
    try:
        tag, _, hour = subprocess.run(["osascript", "-l", "JavaScript", "-e", ask], capture_output=True, text=True, timeout=5).stdout.strip().partition(" ")
    except (OSError, subprocess.TimeoutExpired):
        return None, None
    return tag or None, "H" in hour or "k" in hour if hour else None


def colours():
    """The desktop's own theme. A Mac has none to offer."""


def wallpaper():
    """Only on Linux."""


def apple_shortcuts():
    return sorted(subprocess.run(["shortcuts", "list"], capture_output=True, text=True).stdout.splitlines(), key=str.casefold)


def installed_apps():
    found = {}
    for folder in map(lambda name: Path(name).expanduser(), APP_FOLDERS):
        for path in [*folder.glob("*.app"), *folder.glob("*/*.app")]:      # web apps sit in a folder of their browser
            if not path.name.startswith("."):
                found.setdefault(path.stem, {"name": path.stem})
    found.setdefault("Finder", {"name": "Finder"})
    return sorted(found.values(), key=lambda app: app["name"].casefold())


# ---- the Mac tools

def tap(words):      # PhoneBox itself turns ~ into the home folder; no space, so no quoting
    return "~/.local/share/dekko/bin/dekko-mac", words


def task(words, part="tasks"):
    return PYTHON, f"~/.local/share/dekko/lib/dekko_{part}.py {words}"


def build_tools(chosen, dry_run):
    """Builds what is out of date. macOS ties permissions to the exact program, so an unchanged one is left alone."""
    target = CACHE if dry_run else SHARE
    helper = target / PROGRAM.relative_to(SHARE)
    jobs = [("helper", helper, "14.0")]
    if chosen["meetings"]["enabled"]:
        jobs.append(("meetings", target / MEETINGS.name / "Contents/MacOS/dekko-meetings", "14.0"))
    if chosen["recorder"]["enabled"]:
        jobs.append(("recorder", target / RECORDER.name / "Contents/MacOS/dekko-recorder", "15.0"))
    if has_reminders(chosen):
        jobs.append(("reminders", target / REMINDERS.name / "Contents/MacOS/dekko-reminders", "14.0"))
    if not dry_run:
        for app, is_on in ((MEETINGS, chosen["meetings"]["enabled"]), (RECORDER, chosen["recorder"]["enabled"]), (REMINDERS, has_reminders(chosen))):
            if app.exists() and not is_on:
                shutil.rmtree(app)
    for finish in [start_build(*job) for job in jobs]:      # all compilers run at once
        if finish:
            finish()
    return [str(helper)]


def has_reminders(chosen):
    return chosen["tasks"]["enabled"] and chosen["tasks"]["from"] == "reminders"


def start_build(part, program, oldest):
    """Starts one compiler and returns the function that waits for it, or None when the program is up to date."""
    sources = sorted((ROOT / "mac/shared").glob("*.swift")) + sorted((ROOT / "mac" / part).glob("*.swift"))
    info = ROOT / "mac" / part / "Info.plist"
    stamp = hashlib.sha256(b"".join(file.read_bytes() for file in [*sources, *([info] if info.exists() else [])])).hexdigest()
    stamp_file = program.with_name(program.name + ".sources") if not info.exists() else program.parents[1] / "Resources/sources"
    if program.exists() and stamp_file.exists() and stamp_file.read_text() == stamp:
        return None
    program.parent.mkdir(parents=True, exist_ok=True)
    new = program.with_name(program.name + ".new")
    target = f"{platform.machine()}-apple-macos{oldest}"
    compiler = subprocess.Popen(["swiftc", "-swift-version", "5", "-O", "-target", target, "-o", str(new), *map(str, sources)],
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    def finish():
        output, _ = compiler.communicate()
        if compiler.returncode:
            raise InstallError(f"The {part} tool could not be built:\n{output.strip()}")
        new.replace(program)
        stamp_file.parent.mkdir(parents=True, exist_ok=True)
        stamp_file.write_text(stamp)
        signed = program
        if info.exists():
            copy_file(info, program.parents[1] / "Info.plist")
            signed = program.parents[2]
        name = LABEL + part
        subprocess.run(["codesign", "--force", "--sign", "-", "--identifier", name, str(signed)], check=True, capture_output=True)
    return finish


# ---- LaunchAgents

def wanted_agents(chosen):
    agents = {"watcher": [*HELPER, "watch"]}
    if chosen["tasks"]["enabled"]:
        agents["tasks"] = [str(REMINDERS / "Contents/MacOS/dekko-reminders")] if has_reminders(chosen) else [PYTHON, str(SHARE / "lib/dekko_tasks.py"), "watch"]
    if chosen["stopwatch"]["enabled"]:
        agents["stopwatch"] = [PYTHON, str(SHARE / "lib/dekko_stopwatch.py"), "watch"]
    if chosen["meetings"]["enabled"]:
        agents["meetings"] = [str(MEETINGS / "Contents/MacOS/dekko-meetings")]
    return agents


def launchctl(*words):
    return subprocess.run(["launchctl", *words], capture_output=True, text=True)


def place_of(name):
    return AGENTS_DIR / f"{LABEL}{name}.plist"


def start_agents(chosen):
    stop_agents()
    AGENTS_DIR.mkdir(parents=True, exist_ok=True)
    (SHARE / "state").mkdir(parents=True, exist_ok=True)
    for name, command in wanted_agents(chosen).items():
        log = SHARE / "state" / f"{name}.log"
        log.write_text("")      # one install, one log: it never grows old
        place_of(name).write_bytes(plistlib.dumps({
            "Label": LABEL + name,
            "ProgramArguments": command,
            "RunAtLoad": True,
            "KeepAlive": {"SuccessfulExit": False},
            "ThrottleInterval": 30,
            "ProcessType": "Background",
            "StandardErrorPath": str(log),
        }))
        done = launchctl("bootstrap", f"gui/{os.getuid()}", str(place_of(name)))
        if done.returncode:
            raise InstallError(f"macOS did not start {LABEL}{name}: {done.stderr.strip()}")


def our_agents():
    return sorted(place.stem[len(LABEL):] for place in AGENTS_DIR.glob(LABEL + "*.plist"))


def is_running(name):
    return launchctl("print", f"gui/{os.getuid()}/{LABEL}{name}").returncode == 0


def end_recording():
    """Saves the film of a recorder that runs. The number in its file may long be another program's."""
    try:
        id = int((SHARE / "state/recorder.pid").read_text())
    except (OSError, ValueError):
        return
    for i in range(100):
        if not subprocess.run(["ps", "-o", "comm=", "-p", str(id)], capture_output=True, text=True).stdout.strip().endswith("/dekko-recorder"):
            return
        if i == 0:
            os.kill(id, signal.SIGINT)
        time.sleep(.1)


def stop_agents():
    for name in our_agents():
        launchctl("bootout", f"gui/{os.getuid()}/{LABEL}{name}")
        for _ in range(50):      # it returns before the program has gone
            if not is_running(name):
                break
            time.sleep(.1)
        place_of(name).unlink()
