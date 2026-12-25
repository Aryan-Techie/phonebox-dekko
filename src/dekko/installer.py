"""Puts Dekko in place, says how it is, and takes it out again.

Everything it writes is in two folders and up to three services:
  ~/.config/dekko              yours: config.json, icons, the Todoist token, backups of PhoneBox's settings
  ~/.local/share/dekko         Dekko's: programs, its copy of the checked config, state. `uninstall` deletes it.
  ~/Library/LaunchAgents/io.github.aryan-techie.dekko.*.plist, or ~/.config/systemd/user/dekko-*.service on Linux
On Windows the folders are %APPDATA%\\Dekko and %LOCALAPPDATA%\\Dekko, and one program that starts when you sign in.
In PhoneBox it touches only items whose id starts with "dekko-" (settings.py).
"""
import json
import re
import subprocess
import sys
import time
from pathlib import Path

from . import __version__, config, icons, pages, phonebox, settings
from .common import CONFIG_DIR, ME, ROOT, SHARE, TOKEN_FILE, InstallError, copy_file, remove_folder, tilde, write_private
from .computer import computer

BACKUPS = CONFIG_DIR / "backups"
STATE_FILE = SHARE / "state" / "install.json"
KEEP_BACKUPS = 10


# ---- install

def install(recommended=False, untested=False, dry_run=False, say=print):
    chosen = config.load()
    hints = computer.check(chosen)
    tasks_from = chosen["tasks"]["from"] if chosen["tasks"]["enabled"] else None
    if tasks_from == "notes" and not Path(chosen["tasks"]["notes"]).expanduser().exists():
        raise InstallError(f"There is no {chosen['tasks']['notes']} for the Tasks page.")
    if tasks_from == "todoist" and not TOKEN_FILE.is_file():
        raise InstallError(f"The Tasks page needs your Todoist token. Run: {ME} token")
    box = phonebox.PhoneBox(chosen["phonebox"])
    version = box.version()
    if not phonebox.is_tested(version) and not untested:
        raise InstallError(f"This is PhoneBox {version}. Dekko {__version__} was tested with {', '.join(phonebox.TESTED)}.x only. "
                           "To try it anyway, add --untested.")

    if computer.NAME == "Mac":
        say("Building the Mac tools" + ("" if computer.PROGRAM.exists() else " (the first time takes a minute)"))
    helper = computer.build_tools(chosen, dry_run)
    built = pages.build_pages(chosen, icons.pictures(chosen, helper, say, config.ICONS_DIR))

    before, revision = box.settings()
    want, state = settings.wanted(chosen, built), read_state()
    after, grids = settings.keep_grids(settings.apply(before, want, state.get("items")), state.get("grids") or [])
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
    copy_file(ROOT / "src/dekko/notes.py", SHARE / "lib/notes.py")
    items, old = settings.ids(want), state.get("items") or {}
    if changes:
        say(f"Saved PhoneBox's settings from before to {tilde(back_up(before))}")
        # written first, with the old items too: if the computer stops here, uninstall still knows what to take out and put back
        both = {part: sorted({*items[part], *(old.get(part) or [])}) for part in items}
        write_private(STATE_FILE, json.dumps({**state, "version": __version__, "displayBefore": display_before, "items": both, "grids": grids}))
        box.save(after, revision)
    write_private(STATE_FILE, json.dumps({**state, "version": __version__, "displayBefore": display_before, "items": items, "grids": grids}))
    computer.start_agents(chosen)
    unused = unused_values(chosen)
    if unused:
        box.forget(unused)
    say("Dekko is installed.")
    for hint in hints:
        say(hint)
    for name in settings.phones_without(after, want):
        say(f"“{name}” shows a choice of pages, and Dekko's are not in it. Add them in PhoneBox: Settings > Phones.")


def unused_values(chosen):
    """Push keys of parts that are off. PhoneBox keeps pushed values, so titles of tasks or meetings would stay with it."""
    parts = {"tasks": chosen["tasks"]["enabled"], "meetings": chosen["meetings"]["enabled"], "recording": chosen["recorder"]["enabled"],
             "dnd": chosen["controls"]["focusShortcut"], "live": chosen["live"]["show"], "away": chosen["standby"]["whenAway"],
             "dark": chosen["standby"]["darkAfter"], "theme": chosen["theme"] == "desktop", "lyrics": chosen["music"]["lyrics"]}
    return tuple(settings.PREFIX + key for key, on in parts.items() if not on)


# ---- update

def update(say=print):
    """Brings Dekko up to date, and what is installed with it."""
    root = update_with_homebrew(say) if homebrew() else computer.NAME == "PC" and computer.update(say) or update_with_git()
    changelog = next(folder / "CHANGELOG.md" for folder in (root, root.parent) if (folder / "CHANGELOG.md").exists())      # Homebrew moves it up
    news = news_since(changelog.read_text(encoding="utf-8"), __version__)
    say(news or "This is the newest version.")
    if read_state().get("version"):      # with the new code, not with what this process has loaded
        command = computer.new_command() if computer.NAME == "PC" and computer.came_with_installer() else [sys.executable, str(root / "dekko")]
        done = subprocess.run([*command, "install"], check=False)
        if done.returncode:
            raise InstallError(f"The new version is here but not installed. When the above is solved: {ME} install")


def homebrew():
    """Homebrew's folder, such as /opt/homebrew, if this Dekko came with it."""
    return Path(*ROOT.parts[:ROOT.parts.index("Cellar")]) if "Cellar" in ROOT.parts else None


def update_with_homebrew(say):
    """Every version has a folder of its own there. Returns that of the newest."""
    say("Homebrew looks for a newer version. That can take a minute.")
    for words in (["update", "--quiet"], ["upgrade", "--quiet", "dekko"]):
        done = subprocess.run([str(homebrew() / "bin/brew"), *words], capture_output=True, text=True, check=False)
        if done.returncode:
            raise InstallError(f"There was no update:\n{done.stderr.strip()}")
    return homebrew() / "opt/dekko/libexec"


def update_with_git():
    if not (ROOT / ".git").exists():
        raise InstallError(f"{tilde(ROOT)} did not come from git, so it cannot update itself. The newest version is at https://github.com/Aryan-Techie/phonebox-dekko")

    def git(*words):
        return subprocess.run(["git", "-C", str(ROOT), *words], capture_output=True, text=True, check=False)
    if git("status", "--porcelain", "--untracked-files=no").stdout.strip():
        raise InstallError(f"You changed Dekko's own files in {tilde(ROOT)}. Commit them, or put them aside with `git stash`, and try again.")
    pulled = git("pull", "--ff-only")
    if pulled.returncode:
        raise InstallError(f"There was no update:\n{pulled.stderr.strip()}")
    return ROOT


def news_since(changelog, version):
    """The parts of the changelog above the one for this version."""
    parts = re.split(r"^(?=## )", changelog, flags=re.M)[1:]
    newer = [part.strip() for part in parts[:next((i for i, part in enumerate(parts) if part.startswith(f"## {version} ")), 0)]]
    return "\n\n".join(newer)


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
            raise phonebox.PhoneBoxError(f"{error}\nNothing was removed. If PhoneBox is no longer on this computer, add --without-phonebox.") from None
        after = settings.remove(settings.restore(before, state.get("displayBefore") or {}), state.get("items"))
        after = settings.close_panel(settings.free_grids(after, state.get("grids") or []), state.get("lanBefore") or {})
        changes = settings.summary(before, after)
        say("PhoneBox: " + ("; ".join(changes) if changes else "nothing to remove"))
    if dry_run:
        say("This was a dry run. Nothing was changed.")
        return
    end_commands()
    if (SHARE / "state/muted-microphones.json").exists() and computer.PROGRAM.exists():
        subprocess.run([*computer.HELPER, "unmute"], capture_output=True, check=False, timeout=30)
    computer.stop_agents()
    if not without_phonebox:
        if changes:
            say(f"Saved PhoneBox's settings from before to {tilde(back_up(before))}")
            box.save(after, revision)
        box.forget(settings.PREFIX)
        if (before.get("lan") or {}) != (after.get("lan") or {}) and box.lan().get("restartNeeded"):
            say("PhoneBox restarts once, to close its port in your network.")
            box.restart()
    for folder in (SHARE, computer.CACHE):
        remove_folder(folder)
    if purge and CONFIG_DIR.exists():
        remove_folder(CONFIG_DIR)
        say("Dekko is gone, with your config, icons, token and backups.")
    else:
        say(f"Dekko is gone. Your config, icons, token and backups are still in {tilde(CONFIG_DIR)}.")
    if homebrew():
        return say("What is left is the command. Homebrew takes it away: brew uninstall dekko")
    if computer.NAME == "PC" and computer.came_with_installer():
        return computer.leave()
    link = Path("~/.local/bin/dekko").expanduser()
    linked = link.is_symlink() and link.resolve() == ROOT / "dekko"
    say(f"What is left is what you got it with: {tilde(ROOT)}" + (f" and {tilde(link)}" if linked else "") + ". Delete that too if you don't want it back.")


def end_commands():
    """Ends the commands of tiles that still run: nothing on the phone could do that any more."""
    try:
        chosen = json.loads((SHARE / "config.json").read_text(encoding="utf-8"))["shortcuts"]
    except (OSError, ValueError, KeyError):
        return
    for item in chosen["grid"] + chosen["dock"]:
        if item.get("run") and computer.PROGRAM.exists():
            subprocess.run([*computer.HELPER, "close", item["id"]], capture_output=True, check=False, timeout=30)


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
                say(f"        It changed since the last install. Run {ME} install to use it.")
        except (OSError, ValueError):
            pass
    box = phonebox.PhoneBox((chosen or config.DEFAULTS)["phonebox"])
    try:
        version = box.version()
        say(f"PhoneBox: {version}" + ("" if phonebox.is_tested(version) else ", not tested with this Dekko"))
        current, _ = box.settings()
        counts = [f"{sum(map(settings.is_ours, current.get(part) or []))} {part}" for part in ("pages", "shortcuts", "rules")]
        say("        " + ", ".join(counts) + " of Dekko's")
        here = [f"{count} {kind}{'s' if count > 1 else ''}" for kind, count in box.connected().items() if count]
        say(f"Connected: {' and '.join(here) or 'no phone, and no browser'}")
    except phonebox.PhoneBoxError as error:
        say(f"PhoneBox: {error}")
    for name in computer.our_agents():
        lines = (SHARE / "state" / f"{name}.log").read_text(encoding="utf-8", errors="replace").strip().splitlines() if SHARE.exists() else []
        say(f"{name.capitalize()}: {'running' if computer.is_running(name) else 'not running'}" + (f" ({lines[-1]})" if lines else ""))


# ---- files

def read_state():
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def back_up(current):
    """PhoneBox leaves its keys and tokens out of what it sends, but not the addresses of calendars and feeds."""
    place = BACKUPS / time.strftime("phonebox-%Y-%m-%d-%H%M%S.json")
    write_private(place, json.dumps(current, ensure_ascii=False, indent=1))
    for old in sorted(BACKUPS.glob("phonebox-*.json"))[:-KEEP_BACKUPS]:
        old.unlink()
    return place
