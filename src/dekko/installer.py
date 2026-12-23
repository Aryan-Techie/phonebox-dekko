"""Puts Dekko in place, says how it is, and takes it out again.

Everything it writes is in two folders and up to three LaunchAgents:
  ~/.config/dekko              yours: config.json, icons, the Todoist token, backups of PhoneBox's settings
  ~/.local/share/dekko         Dekko's: programs, its copy of the checked config, state. `uninstall` deletes it.
  ~/Library/LaunchAgents/io.github.aryan-techie.dekko.*.plist
In PhoneBox it touches only items whose id starts with "dekko-" (settings.py).
"""
import hashlib
import json
import os
import platform
import plistlib
import shutil
import subprocess
import time
from pathlib import Path

from . import __version__, config, icons, pages, phonebox, settings

ROOT = Path(__file__).resolve().parents[2]
CONFIG_DIR = config.CONFIG_DIR
BACKUPS = CONFIG_DIR / "backups"
TOKEN_FILE = CONFIG_DIR / "todoist-token"
SHARE = Path("~/.local/share/dekko").expanduser()
STATE_FILE = SHARE / "state" / "install.json"
CACHE = Path("~/Library/Caches/dekko").expanduser()      # tools built only to look: for a dry run and the settings page
AGENTS_DIR = Path("~/Library/LaunchAgents").expanduser()
LABEL = "io.github.aryan-techie.dekko."
KEEP_BACKUPS = 10

HELPER = SHARE / "bin" / "dekko-mac"
MEETINGS = SHARE / "Dekko Meetings.app"
RECORDER = SHARE / "Dekko Recorder.app"


class InstallError(Exception):
    """Something the user has to do first. The text says what."""


# ---- install

def install(recommended=False, untested=False, dry_run=False, say=print):
    chosen = config.load()
    check_mac(chosen)
    box = phonebox.PhoneBox(chosen["phonebox"])
    version = box.version()
    if not phonebox.is_tested(version) and not untested:
        raise InstallError(f"This is PhoneBox {version}. Dekko {__version__} was tested with {', '.join(phonebox.TESTED)}.x only. "
                           "To try it anyway, add --untested.")

    say("Building the Mac tools" + ("" if HELPER.exists() else " (the first time takes a minute)"))
    helper = build_tools(chosen, dry_run)
    built = pages.build_pages(chosen, icons.pictures(chosen, helper, say, config.ICONS_DIR))

    before, revision = box.settings()
    want, state = settings.wanted(chosen, built), read_state()
    after = settings.apply(before, want, state.get("items"))
    display_before = state.get("displayBefore") or {}
    if recommended:
        after, changed = settings.recommend(after)
        display_before = {**changed, **display_before}      # the oldest values are the user's own
    changes = settings.summary(before, after)
    say("PhoneBox: " + ("; ".join(changes) if changes else "nothing to change"))
    if dry_run:
        say("This was a dry run. Nothing was changed.")
        return

    write_private(SHARE / "config.json", json.dumps(chosen, ensure_ascii=False, indent=1))
    copy_file(ROOT / "src/dekko/tasks.py", SHARE / "lib/dekko_tasks.py")
    items, old = settings.ids(want), state.get("items") or {}
    if changes:
        say(f"Saved PhoneBox's settings from before to {tilde(back_up(before))}")
        # written first, with the old items too: if the Mac stops here, uninstall still knows what to take out and put back
        both = {part: sorted({*items[part], *(old.get(part) or [])}) for part in items}
        write_private(STATE_FILE, json.dumps({"version": __version__, "displayBefore": display_before, "items": both}))
        box.save(after, revision)
    write_private(STATE_FILE, json.dumps({"version": __version__, "displayBefore": display_before, "items": items}))
    start_agents(chosen)
    unused = unused_values(chosen)
    if unused:
        box.forget(unused)
    say("Dekko is installed.")
    for name in settings.phones_without(after, want):
        say(f"“{name}” shows a choice of pages, and Dekko's are not in it. Add them in PhoneBox: Settings > Phones.")


def unused_values(chosen):
    """Push keys of parts that are off. PhoneBox keeps pushed values, so titles of tasks or meetings would stay with it."""
    parts = {"tasks": chosen["tasks"]["enabled"], "meetings": chosen["meetings"]["enabled"], "recording": chosen["recorder"]["enabled"],
             "dnd": chosen["controls"]["focusShortcut"], "lyrics": chosen["music"]["lyrics"]}
    return tuple(settings.PREFIX + key for key, on in parts.items() if not on)


def check_mac(chosen):
    if platform.system() != "Darwin" or int(platform.mac_ver()[0].split(".")[0] or 0) < 14:
        raise InstallError("Dekko needs macOS 14 or later.")
    if chosen["recorder"]["enabled"] and int(platform.mac_ver()[0].split(".")[0]) < 15:
        raise InstallError("Screen recording needs macOS 15. Set recorder.enabled to false in config.json.")
    if not shutil.which("swiftc"):
        raise InstallError("Dekko builds its Mac tools on your Mac and needs Apple's command line tools. Run: xcode-select --install")
    if chosen["tasks"]["enabled"] and not TOKEN_FILE.is_file():
        raise InstallError("The Tasks page needs your Todoist token. Run: ./dekko token")


# ---- the Mac tools

def build_tools(chosen, dry_run):
    """Builds what is out of date. macOS ties permissions to the exact program, so an unchanged one is left alone."""
    target = CACHE if dry_run else SHARE
    helper = target / HELPER.relative_to(SHARE)
    jobs = [("helper", helper, "14.0")]
    if chosen["meetings"]["enabled"]:
        jobs.append(("meetings", target / MEETINGS.name / "Contents/MacOS/dekko-meetings", "14.0"))
    if chosen["recorder"]["enabled"]:
        jobs.append(("recorder", target / RECORDER.name / "Contents/MacOS/dekko-recorder", "15.0"))
    if not dry_run:
        for app, part in ((MEETINGS, "meetings"), (RECORDER, "recorder")):
            if app.exists() and not chosen[part]["enabled"]:
                shutil.rmtree(app)
    for finish in [start_build(*job) for job in jobs]:      # all compilers run at once
        if finish:
            finish()
    return helper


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
    agents = {"watcher": [str(HELPER), "watch"]}
    if chosen["tasks"]["enabled"]:
        agents["tasks"] = ["/usr/bin/python3", str(SHARE / "lib/dekko_tasks.py"), "watch"]
    if chosen["meetings"]["enabled"]:
        agents["meetings"] = [str(MEETINGS / "Contents/MacOS/dekko-meetings")]
    return agents


def launchctl(*words):
    return subprocess.run(["launchctl", *words], capture_output=True, text=True)


def start_agents(chosen):
    stop_agents()
    AGENTS_DIR.mkdir(parents=True, exist_ok=True)
    (SHARE / "state").mkdir(parents=True, exist_ok=True)
    for name, command in wanted_agents(chosen).items():
        place = AGENTS_DIR / f"{LABEL}{name}.plist"
        log = SHARE / "state" / f"{name}.log"
        log.write_text("")      # one install, one log: it never grows old
        place.write_bytes(plistlib.dumps({
            "Label": LABEL + name,
            "ProgramArguments": command,
            "RunAtLoad": True,
            "KeepAlive": {"SuccessfulExit": False},
            "ThrottleInterval": 30,
            "ProcessType": "Background",
            "StandardErrorPath": str(log),
        }))
        done = launchctl("bootstrap", f"gui/{os.getuid()}", str(place))
        if done.returncode:
            raise InstallError(f"macOS did not start {LABEL}{name}: {done.stderr.strip()}")


def our_agents():
    return sorted(AGENTS_DIR.glob(LABEL + "*.plist"))


def is_running(name):
    return launchctl("print", f"gui/{os.getuid()}/{name}").returncode == 0


def stop_agents():
    for place in our_agents():
        launchctl("bootout", f"gui/{os.getuid()}/{place.stem}")
        for _ in range(50):      # it returns before the program has gone
            if not is_running(place.stem):
                break
            time.sleep(.1)
        place.unlink()


# ---- uninstall

def uninstall(purge=False, dry_run=False, without_phonebox=False, say=print):
    address = config.DEFAULTS["phonebox"]
    for file in (SHARE / "config.json", config.CONFIG_FILE):
        try:
            address = json.loads(file.read_text(encoding="utf-8")).get("phonebox") or address
            break
        except (OSError, ValueError):
            continue
    box, state = phonebox.PhoneBox(address), read_state()
    if without_phonebox:
        say("PhoneBox: left as it is")
    else:
        try:
            before, revision = box.settings()
        except phonebox.PhoneBoxError as error:
            raise phonebox.PhoneBoxError(f"{error}\nNothing was removed. If PhoneBox is no longer on this Mac, add --without-phonebox.") from None
        after = settings.remove(settings.restore(before, state.get("displayBefore") or {}), state.get("items"))
        changes = settings.summary(before, after)
        say("PhoneBox: " + ("; ".join(changes) if changes else "nothing to remove"))
    if dry_run:
        say("This was a dry run. Nothing was changed.")
        return
    stop_agents()
    if not without_phonebox:
        if changes:
            say(f"Saved PhoneBox's settings from before to {tilde(back_up(before))}")
            box.save(after, revision)
        box.forget(settings.PREFIX)
    for folder in (SHARE, CACHE):
        if folder.exists():
            shutil.rmtree(folder)
    if purge and CONFIG_DIR.exists():
        shutil.rmtree(CONFIG_DIR)
        say("Dekko is gone, with your config, icons, token and backups.")
    else:
        say(f"Dekko is gone. Your config, icons, token and backups are still in {tilde(CONFIG_DIR)}.")


# ---- status

def status(say=print):
    """Says what is there. Changes nothing."""
    installed = read_state().get("version")
    say(f"Dekko {__version__}" + (f", installed: {installed}" if installed else ", not installed"))
    try:
        chosen = config.load()
        say(f"Config: {tilde(config.CONFIG_FILE)} is fine")
    except config.ConfigError as error:
        say(f"Config: {error}")
        chosen = None
    if chosen and installed:
        try:
            if json.loads((SHARE / "config.json").read_text(encoding="utf-8")) != chosen:
                say("        It changed since the last install. Run ./dekko install to use it.")
        except (OSError, ValueError):
            pass
    box = phonebox.PhoneBox((chosen or config.DEFAULTS)["phonebox"])
    try:
        version = box.version()
        say(f"PhoneBox: {version}" + ("" if phonebox.is_tested(version) else ", not tested with this Dekko"))
        current, _ = box.settings()
        counts = [f"{sum(map(settings.is_ours, current.get(part) or []))} {part}" for part in ("pages", "shortcuts", "rules")]
        say("        " + ", ".join(counts) + " of Dekko's")
        now = time.time() * 1000
        online = [phone for phone in box.phones() if now - (phone.get("lastSeen") or 0) < 20000]
        say(f"Phone: {'connected' if online else 'not connected'}")
    except phonebox.PhoneBoxError as error:
        say(f"PhoneBox: {error}")
    for place in our_agents():
        name = place.stem
        lines = (SHARE / "state" / f"{name[len(LABEL):]}.log").read_text().strip().splitlines() if SHARE.exists() else []
        say(f"{name[len(LABEL):].capitalize()}: {'running' if is_running(name) else 'not running'}" + (f" ({lines[-1]})" if lines else ""))


# ---- files

def read_state():
    try:
        return json.loads(STATE_FILE.read_text())
    except (OSError, ValueError):
        return {}


def back_up(current):
    """PhoneBox leaves its keys and tokens out of what it sends, but not the addresses of calendars and feeds."""
    place = BACKUPS / time.strftime("phonebox-%Y-%m-%d-%H%M%S.json")
    write_private(place, json.dumps(current, ensure_ascii=False, indent=1))
    for old in sorted(BACKUPS.glob("phonebox-*.json"))[:-KEEP_BACKUPS]:
        old.unlink()
    return place


def write_private(path, text):
    """A file only the user can read, written whole or not at all."""
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".new")
    with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as file:
        file.write(text)
    part.replace(path)


def copy_file(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def tilde(path):
    home = str(Path.home())
    return "~" + str(path)[len(home):] if str(path).startswith(home + "/") else str(path)
