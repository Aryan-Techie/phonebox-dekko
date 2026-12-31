"""Puts Dekko in place, says how it is, and takes it out again.

Everything it writes is in two folders and up to three services:
  ~/.config/dekko              yours: config.json, icons, the Todoist token, backups of PhoneBox's settings
  ~/.local/share/dekko         Dekko's: programs, its copy of the checked config, state. `uninstall` deletes it.
  ~/Library/LaunchAgents/io.github.aryan-techie.dekko.*.plist, or ~/.config/systemd/user/dekko-*.service on Linux
On Windows the folders are %APPDATA%\\Dekko and %LOCALAPPDATA%\\Dekko, and one program that starts when you sign in.
In PhoneBox it touches only items whose id starts with "dekko-" (settings.py).
"""
import json
import subprocess
import time
from pathlib import Path

from . import __version__, config, icons, pages, phonebox, settings
from .common import CONFIG_DIR, ME, ROOT, SHARE, TOKEN_FILE, InstallError, UntestedPhoneBox, copy_file, remove_folder, tilde, write_private
from .computer import computer

BACKUPS = CONFIG_DIR / "backups"
STATE_FILE = SHARE / "state" / "install.json"
KEEP_BACKUPS = 10


# ---- install

def install(recommended=False, untested=False, dry_run=False, say=print):
    chosen = config.load()
    hints = computer.check(chosen)
    if any(item.get("keys") for item in config.tiles(chosen)):
        hints = [*hints, *filter(None, [computer.keys_need()])]
    tasks_from = chosen["tasks"]["from"] if chosen["tasks"]["enabled"] else None
    if tasks_from == "notes" and not Path(chosen["tasks"]["notes"]).expanduser().exists():
        raise InstallError(f"There is no {chosen['tasks']['notes']} for the Tasks page.")
    if tasks_from == "todoist" and not TOKEN_FILE.is_file():
        raise InstallError(f"The Tasks page needs your Todoist token. Run: {ME} token")
    box = phonebox.PhoneBox(chosen["phonebox"])
    version, state = box.version(), read_state()
    unknown = None if phonebox.is_tested(version) else ".".join(version.split(".")[:2])
    if unknown and not untested and state.get("untested") != unknown:      # who said yes to it once is not asked again
        raise UntestedPhoneBox(f"This is PhoneBox {version}. Dekko {__version__} was tested with {', '.join(phonebox.TESTED)}.x only.", version)
    if unknown:
        hints = [*hints, f"This is PhoneBox {version}, which Dekko {__version__} was not tested with."]
    state["untested"] = unknown

    if computer.NAME == "Mac":
        say("Building the Mac tools" + ("" if computer.PROGRAM.exists() else " (the first time takes a minute)"))
    helper = computer.build_tools(chosen, dry_run)
    pictures = icons.pictures(chosen, helper, say, config.ICONS_DIR)

    before, revision = box.settings()
    soon = settings.recommend(before)[0] if recommended else before
    built = pages.build_pages(chosen, pictures, fahrenheit=settings.fahrenheit(before), behind=settings.behind(chosen, soon))
    want = settings.wanted(chosen, built)
    after, grids = settings.keep_grids(settings.apply(before, want, state.get("items")), state.get("grids") or [])
    display_before = state.get("displayBefore") or {}
    if not dry_run and (before.get("updates") or {}).get("auto", True) and not state.get("toldOfUpdates"):
        state["toldOfUpdates"] = True
        hints = [*hints, f"PhoneBox installs its own new versions by itself, and Dekko {__version__} was tested with {', '.join(phonebox.TESTED)}.x only. To decide yourself when, turn that off in PhoneBox: Settings, Updates."]
    if recommended:
        after, changed = settings.recommend(after)
        display_before = {**changed, **display_before}      # the oldest values are the user's own
    changes = settings.summary(before, after)
    say("PhoneBox: " + ("; ".join(changes) if changes else "nothing to change"))
    if dry_run:
        say("This was a dry run. Nothing was changed.")
        return

    write_private(SHARE / "config.json", json.dumps(chosen, ensure_ascii=False, indent=1))
    for file, name in (("tasks.py", "dekko_tasks.py"), ("notes.py", "notes.py"), ("window.py", "dekko_window.py"), ("stopwatch.py", "dekko_stopwatch.py")):
        copy_file(ROOT / "src/dekko" / file, SHARE / "lib" / name)
    items, old = settings.ids(want), state.get("items") or {}
    if changes:
        say(f"Saved PhoneBox's settings from before to {tilde(back_up(before))}")
        # written first, with the old items too: if the computer stops here, uninstall still knows what to take out and put back
        both = {part: sorted({*items[part], *(old.get(part) or [])}) for part in items}
        write_private(STATE_FILE, json.dumps({**state, "version": __version__, "displayBefore": display_before, "items": both, "grids": grids}))
        box.save(after, revision)
    write_private(STATE_FILE, json.dumps({**state, "version": __version__, "displayBefore": display_before, "items": items, "grids": grids}))
    if not chosen["recorder"]["enabled"]:      # without the button nothing on the phone could
        computer.end_recording()
    if not chosen["stopwatch"]["enabled"]:
        end_stopwatch()
    computer.start_agents(chosen)
    unused = unused_values(chosen)
    if unused:
        box.forget(unused)
    say("Dekko is installed.")
    for hint in hints:
        say(hint)
    for name in settings.phones_without(after, want):
        say(f"“{name}” shows a choice of pages, and Dekko's are not in it. Add them in PhoneBox: Settings > Phones.")
    if not state.get("version"):      # once, the first time
        say("If you like it, a star helps other people find it: https://github.com/Aryan-Techie/phonebox-dekko")


def unused_values(chosen):
    """Push keys of parts that are off. PhoneBox keeps pushed values, so titles of tasks or meetings would stay with it."""
    parts = {"stopwatch": chosen["stopwatch"]["enabled"], "tasks": chosen["tasks"]["enabled"], "meetings": chosen["meetings"]["enabled"], "recording": chosen["recorder"]["enabled"],
             "dnd": chosen["controls"]["focusShortcut"], "live": chosen["live"]["show"], "away": chosen["standby"]["whenAway"],
             "dark": chosen["standby"]["darkAfter"], "theme": chosen["theme"] == "desktop",
             "wallpaper": chosen["theme"] == "desktop" and chosen["wallpaper"] is True, "lyrics": chosen["music"]["lyrics"]}
    return tuple(settings.PREFIX + key for key, on in parts.items() if not on)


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
        changes, hooks = settings.summary(before, after), state.get("hooks") or []
        say("PhoneBox: " + ("; ".join(changes) if changes else "nothing to remove"))
        if hooks:
            say(f"PhoneBox: takes its hook out of {' and '.join(phonebox.ASKING[agent] for agent in hooks)}. What they ask comes only on the computer again")
    if dry_run:
        say("This was a dry run. Nothing was changed.")
        return
    end_commands()
    end_stopwatch()
    if (SHARE / "state/muted-microphones.json").exists() and computer.PROGRAM.exists():
        subprocess.run([*computer.HELPER, "unmute"], capture_output=True, check=False, timeout=30)
    computer.stop_agents()
    if not without_phonebox:
        if changes:
            say(f"Saved PhoneBox's settings from before to {tilde(back_up(before))}")
            box.save(after, revision)
        box.forget(settings.PREFIX)
        for agent in hooks:
            try:
                box.answer_for(agent, False)
            except phonebox.PhoneBoxError as error:      # the agent's own file may be broken. That keeps nothing of ours here
                say(f"The hook of {phonebox.ASKING[agent]} is still there: {error}")
        if (before.get("lan") or {}) != (after.get("lan") or {}) and box.lan().get("restartNeeded"):
            say("PhoneBox restarts once, to close its port in your network.")
            box.restart()
    for folder in (SHARE, computer.CACHE):
        remove_folder(folder)
    yours = "our config, icons, token" + (", backups and the times of the stopwatch" if (CONFIG_DIR / "stopwatch.csv").exists() else " and backups")
    if purge and CONFIG_DIR.exists():
        remove_folder(CONFIG_DIR)
        say(f"Dekko is gone, with y{yours}.")
    else:
        say(f"Dekko is gone. Y{yours} are still in {tilde(CONFIG_DIR)}.")
    if homebrew():
        return say("What is left is the command. Homebrew takes it away: brew uninstall dekko")
    if computer.NAME == "PC" and computer.came_with_installer():
        return computer.leave()
    link = Path("~/.local/bin/dekko").expanduser()
    linked = link.is_symlink() and link.resolve() == ROOT / "dekko"
    say(f"What is left is what you got it with: {tilde(ROOT)}" + (f" and {tilde(link)}" if linked else "") + ". Delete that too if you don't want it back.")


def homebrew():
    """Homebrew's folder, such as /opt/homebrew, if this Dekko came with it."""
    return Path(*ROOT.parts[:ROOT.parts.index("Cellar")]) if "Cellar" in ROOT.parts else None


def end_commands():
    """Ends the commands of tiles that still run, and a recording: nothing on the phone could do that any more."""
    computer.end_recording()
    try:
        chosen = json.loads((SHARE / "config.json").read_text(encoding="utf-8"))
        chosen["shortcuts"].setdefault("more", [])      # one from before 1.19 has none
        items = config.tiles(chosen)
    except (OSError, ValueError, KeyError):
        return
    for item in items:
        if item.get("run") and computer.PROGRAM.exists():
            subprocess.run([*computer.HELPER, "close", item["id"]], capture_output=True, check=False, timeout=30)


def end_stopwatch():
    """Finishes what it counts: nothing on the phone could do that any more, and the time was worked."""
    if (SHARE / "state/stopwatch.json").exists():
        program, words = computer.task("finish", "stopwatch")
        subprocess.run([str(Path(part).expanduser()) if part.startswith("~") else part for part in (program, *words.split())], capture_output=True, check=False, timeout=30)


# ---- status

def facts():
    """What is there. Asks only PhoneBox, and changes nothing."""
    found = {"version": __version__, "installed": read_state().get("version"), "config": {"file": tilde(config.CONFIG_FILE), "problem": None, "changed": False},
             "phonebox": {"version": None, "tested": False, "problem": None}, "programs": {}}
    chosen = None
    try:
        chosen = config.load()
    except config.ConfigError as error:
        found["config"]["problem"] = str(error)
    if chosen and found["installed"]:
        try:
            found["config"]["changed"] = json.loads((SHARE / "config.json").read_text(encoding="utf-8")) != chosen
        except (OSError, ValueError):
            pass
    box = phonebox.PhoneBox((chosen or config.DEFAULTS)["phonebox"])
    try:
        version = box.version()
        found["phonebox"].update(version=version, tested=phonebox.is_tested(version))
        current, _ = box.settings()
        found["phonebox"]["ours"] = {part: sum(map(settings.is_ours, current.get(part) or [])) for part in ("pages", "shortcuts", "rules")}
        found["phonebox"]["connected"] = box.connected()
    except phonebox.PhoneBoxError as error:
        found["phonebox"]["problem"] = str(error)
    for name in computer.our_agents():
        lines = (SHARE / "state" / f"{name}.log").read_text(encoding="utf-8", errors="replace").strip().splitlines() if SHARE.exists() else []
        found["programs"][name] = {"running": computer.is_running(name), "last": lines[-1] if lines else None}
    return found


def status(found, say=print):
    """The same in words."""
    say(f"Dekko {found['version']}" + (f", installed: {found['installed']}" if found["installed"] else ", not installed"))
    if found["newer"]:
        say(f"        {found['newer']['version']} is out. To see what is new: {ME} update")
    say(f"Config: {found['config']['problem'] or found['config']['file'] + ' is fine'}")
    if found["config"]["changed"]:
        say(f"        It changed since the last install. Run {ME} install to use it.")
    box = found["phonebox"]
    if box["version"]:
        say(f"PhoneBox: {box['version']}" + ("" if box["tested"] else ", not tested with this Dekko"))
    if "ours" in box:
        say("        " + ", ".join(f"{count} {part}" for part, count in box["ours"].items()) + " of Dekko's")
    if "connected" in box:
        here = [f"{count} {kind}{'s' if count > 1 else ''}" for kind, count in box["connected"].items() if count]
        say(f"Connected: {' and '.join(here) or 'no phone, and no browser'}")
    if box["problem"]:
        say(f"PhoneBox: {box['problem']}")
    for name, program in found["programs"].items():
        say(f"{name.capitalize()}: {'running' if program['running'] else 'not running'}" + (f" ({program['last']})" if program["last"] else ""))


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
