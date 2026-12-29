"""What a tap on the phone does on the computer. PhoneBox starts this with a fixed word and at most one number or the id of
a shortcut; what that id opens is looked up here, in the user's own config.json."""
import sys
import time
from pathlib import Path

from . import part

USAGE = """these are the words it knows:
  watch                         keep the phone up to date (started at login)
  open|close <id>               a shortcut from config.json
  run <id>                      its command, and wait for it
  volume <0-100>                output <n>          refresh
  media prev|playpause|here|next     seek <ms>           lyrics 0|1
  dnd   microphone   unmute   screenshot   screenshots-folder   record   lock   screen-saver   sleep
  join <n>                      open a meeting's link
  task <address or file>        show a task in Todoist or in your notes
  session <n>                   the window an AI session runs in
  notice <n>                    the app a notification came from
  page <name>                   tasks, shortcuts, music, agents, controls, standby, next or previous
  shown <n>                     the pages say where the phone is, for the way back
  icon <app or picture> <file.png> <size>"""
PAGES = {"stopwatch": "stopwatch", "tasks": "tasks", "shortcuts": "shortcuts", "music": "music", "agents": "agents", "controls": "shortcuts", "standby": "shortcuts"}
BUTTONS = ("dnd", "screenshot", "screenshots-folder", "record", "lock", "screen-saver", "sleep")


def on_screen(agent):
    """The page of Dekko's that is on the phone, counted from 1, as the pages said last. 0 if it is another one."""
    trail = (agent.json("push/dekko-page") or {}).get("data")
    return trail % 10 if isinstance(trail, int) else 0


def main(words):
    # what a command does not need is not loaded: this runs on every tap
    from .common import Agent, Config, fail
    command, word = (words + ["", ""])[:2]

    if command == "icon":      # needs no settings: the installer runs it before they are in place
        if len(words) != 4 or not words[3].isdigit() or not part("pictures").icon(word, Path(words[2]), int(words[3])):
            fail(f"no icon for “{word}”")
        return
    if command == "watch":
        from .watcher import Watcher
        return Watcher().run()
    if command == "keep" and sys.platform == "win32":      # Linux has systemd for this
        return part("keeper").run()

    config = Config()
    agent = Agent(config["phonebox"])

    def value():
        if not (word.isascii() and word.isdigit()):
            fail(f"{command} needs a number")
        return int(word)

    if command in ("open", "close", "run"):
        item = next((item for item in config.items if item["id"] == word), None)
        if not item:
            fail(f"no shortcut “{word}” in config.json")
        if command == "run" and item.get("run"):      # started by `open`, which has got everything ready
            return part("commands").run(item, agent, lambda: part("ears").tell_watcher())
        part("programs").get_ready()
        if item.get("run"):
            commands = part("commands")
            commands.start(word) if command == "open" else commands.stop(word)
        elif item.get("path"):
            if command == "open":
                part("programs").show(Path(item["path"]).expanduser(), word)
        elif command == "run":
            fail(f"“{item['name']}” is not a command")
        else:
            open_or_close(command, item)
    elif command in ("volume", "output", "refresh"):
        sound = part("sound")
        if command == "volume":
            sound.set_volume(value())
        else:
            if command == "output":
                sound.choose(value())
            agent.push("outputs", sound.outputs(config["controls"]["hideOutputs"]))
    elif command == "media" and word == "here":      # from the island on another page: PhoneBox is not to turn to Music for it (music.py)
        agent.push("here", int(time.time() * 1000))
        agent.request("media/playpause", "POST")
    elif command == "media" and word in ("prev", "playpause", "next"):
        agent.request("media/" + word, "POST")
    elif command == "microphone":
        part("live").toggle_mute(config["live"]["ignore"])
    elif command == "unmute":
        part("live").unmute()
    elif command == "seek":
        agent.request(f"media/seek?ms={value()}", "POST")
    elif command == "lyrics":
        agent.push("lyrics", value() == 1)
    elif command == "page" and (word in PAGES or word in ("next", "previous")):
        # A page of Dekko's on the screen does it itself, and knows the way back (pages/shared/hotkeys.js). Any other page
        # cannot hear this, so then PhoneBox is asked to turn to the right one.
        turn = word in PAGES and not on_screen(agent)
        agent.push("go", {"to": word, "id": int(time.time() * 1000), **({"turn": True} if turn else {})})
        if turn:
            agent.request(f"goto/dekko-{PAGES[word]}?countdown=0", "POST")      # at once: it would count down from three first
    elif command == "shown":
        trail = min(99, value())
        # Ending in 0, the page says that it is gone and none of ours came. PhoneBox tells a page nothing more once it is gone, so it
        # may not know that one did.
        if trail % 10 or on_screen(agent) in (0, trail // 10):
            agent.push("page", trail)
    elif command == "join":
        from . import meetings
        part("programs").get_ready()
        if not meetings.join(value()):
            fail(f"no link for meeting {word}")
    elif command == "session":
        from . import sessions
        sessions.show(value(), agent)
    elif command == "notice":
        from . import notices
        part("programs").get_ready()
        app = notices.Notices(config["notifications"]).by_number(value())
        if not app:
            fail(f"The phone may not hear from an app {word}, so it cannot open it either.")
        open_or_close("show", {"app": app.id})
    elif command == "task" and is_task(word):
        part("programs").get_ready()
        part("programs").show_task(word)
    elif command in BUTTONS:
        part("programs").get_ready()
        button(command, config, agent)
    else:
        fail(USAGE)

    if command in ("open", "close", "notice", "dnd", "record", "microphone"):
        part("ears").tell_watcher()


def is_task(address):
    """Todoist's page of a task, Obsidian's address of a note, or a file of notes. Nothing else is opened for a task."""
    return address.startswith(("https://app.todoist.com/app/task/", "obsidian://open?path=")) or Path(address).is_absolute()


def open_or_close(command, item):
    """`open` is a tap on a tile: a second one goes back to what was there before. `show` never does."""
    from .common import fail
    apps, desktop = part("apps"), part("desktop")
    app = apps.find(item["app"]) if item.get("app") else None
    if item.get("app") and not app:
        fail(f"There is no app called “{item['app']}” on this computer.")
    screen = desktop.find()
    windows = screen.windows() if screen else []
    mine = [window for window in windows if (app.owns(window.kind) if app else apps.site_owns(item, window.kind))]
    if command == "close":
        for window in mine:      # as a click on its cross would: the app may still ask what to do with your work
            screen.close(window)
    elif mine and command == "show":
        screen.show(desktop.newest(mine))
    elif mine:
        desktop.toggle(screen, windows, mine)
    elif app:
        app.start()
    else:
        apps.open_site(item)


def button(command, config, agent):
    from .common import fail
    system, controls = part("system"), config["controls"]
    if command == "dnd":
        on = system.toggle_quiet()
        if on is not None:
            agent.push("dnd", {"on": on})
    elif command == "screenshot":
        if "://" in controls["screenshot"]:
            part("programs").show(controls["screenshot"], "screenshot")
        elif not system.screenshot(controls["screenshotFolder"]):
            fail("There is no program for screenshots that Dekko knows.")
    elif command == "screenshots-folder":
        part("programs").show(system.screenshots(controls["screenshotFolder"]), "folder")
    elif command == "record":
        running = system.recording()
        if running:
            agent.push("recording", system.stop_recording(*running))
        else:
            now = part("desktop").find()
            agent.push("recording", system.start_recording(config["recorder"]["folder"], config["recorder"]["microphone"], now.screen() if now else None))
    elif command == "lock":
        system.lock()
    elif command == "screen-saver":
        system.screen_saver()
    elif command == "sleep":
        system.sleep()
