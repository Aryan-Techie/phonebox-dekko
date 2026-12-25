"""dekko-linux: what a tap on the phone does on the computer. PhoneBox starts it with a fixed word and at most one number
or the id of a shortcut; what that id opens is looked up here, in the user's own config.json."""
import time
from pathlib import Path

USAGE = """usage: dekko-linux <command>
  watch                         keep the phone up to date (started by systemd)
  open|close <id>               a shortcut from config.json
  run <id>                      its command, and wait for it
  volume <0-100>                output <n>          refresh
  media prev|playpause|next     seek <ms>           lyrics 0|1
  dnd   microphone   screenshot   screenshots-folder   record   lock   screen-saver   sleep
  join <n>                      open a meeting's link
  task <address or file>        show a task in Todoist or in your notes
  page <name>                   tasks, shortcuts, music, controls, standby, next or previous
  icon <app or picture> <file.png> <size>"""
PAGES = {"tasks": "tasks", "shortcuts": "shortcuts", "music": "music", "controls": "shortcuts", "standby": "shortcuts"}


def main(words):
    # what a command does not need is not loaded: this runs on every tap
    from .common import Agent, Config, fail, join_session, launch
    command, word = (words + ["", ""])[:2]

    if command == "icon":      # needs no settings: the installer runs it before they are in place
        from . import pictures
        if len(words) != 4 or not words[3].isdigit() or not pictures.icon(word, Path(words[2]), int(words[3])):
            fail(f"no icon for “{word}”")
        return
    if command == "watch":
        from .watcher import Watcher
        return Watcher().run()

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
        join_session()
        if item.get("run"):
            from . import commands
            from .watcher import tell_watcher
            if command == "run":
                return commands.run(item, agent, tell_watcher)
            commands.start(word) if command == "open" else commands.stop(word)
        elif item.get("path"):
            if command == "open":
                launch(["xdg-open", str(Path(item["path"]).expanduser())], word)
        elif command == "run":
            fail(f"“{item['name']}” is not a command")
        else:
            open_or_close(command, item)
    elif command in ("volume", "output", "refresh"):
        from . import sound
        if command == "volume":
            sound.set_volume(value())
        else:
            if command == "output":
                sound.choose(value())
            agent.push("outputs", sound.outputs(config["controls"]["hideOutputs"]))
    elif command == "media" and word in ("prev", "playpause", "next"):
        agent.request("media/" + word, "POST")
    elif command == "microphone":
        from . import live
        live.toggle_mute(config["live"]["ignore"])
    elif command == "seek":
        agent.request(f"media/seek?ms={value()}", "POST")
    elif command == "lyrics":
        agent.push("lyrics", value() == 1)
    elif command == "page" and (word in PAGES or word in ("next", "previous")):
        agent.push("go", {"to": word, "id": int(time.time() * 1000)})
        if word in PAGES:      # a page that is not Dekko's cannot hear the push, so PhoneBox is asked to turn to the right one as well
            agent.request("goto/dekko-" + PAGES[word], "POST")
    elif command == "join":
        from . import meetings
        join_session()
        if not meetings.join(value()):
            fail(f"no link for meeting {word}")
    elif command == "task" and word.startswith(("https://app.todoist.com/app/task/", "obsidian://open?path=", "/")):
        join_session()
        launch(["xdg-open", word], "tasks")
    elif command in ("dnd", "screenshot", "screenshots-folder", "record", "lock", "screen-saver", "sleep"):
        join_session()
        button(command, config, agent)
    else:
        fail(USAGE)

    if command in ("open", "close", "dnd", "record", "microphone"):
        from .watcher import tell_watcher
        tell_watcher()


def open_or_close(command, item):
    from . import apps, desktop
    from .common import fail
    app = apps.find(item["app"]) if item.get("app") else None
    if item.get("app") and not app:
        fail(f"There is no app called “{item['app']}” on this computer.")
    screen = desktop.find()
    windows = screen.windows() if screen else []
    mine = [window for window in windows if (app.owns(window.kind) if app else apps.site_owns(item, window.kind))]
    if command == "close":
        for window in mine:      # as a click on its cross would: the app may still ask what to do with your work
            screen.close(window)
    elif mine:
        desktop.toggle(screen, windows, mine)
    elif app:
        app.start()
    else:
        apps.open_site(item)


def button(command, config, agent):
    from . import system
    from .common import fail, launch
    controls = config["controls"]
    if command == "dnd":
        on = system.toggle_quiet()
        if on is not None:
            agent.push("dnd", {"on": on})
    elif command == "screenshot":
        if "://" in controls["screenshot"]:
            launch(["xdg-open", controls["screenshot"]], "screenshot")
        elif not system.screenshot(controls["screenshotFolder"]):
            fail("There is no program for screenshots that Dekko knows.")
    elif command == "screenshots-folder":
        launch(["xdg-open", str(system.screenshots(controls["screenshotFolder"]))], "folder")
    elif command == "record":
        running = system.recording()
        if running:
            agent.push("recording", system.stop_recording(*running))
        else:
            from . import desktop
            now = desktop.find()
            agent.push("recording", system.start_recording(config["recorder"]["folder"], config["recorder"]["microphone"], now.screen() if now else None))
    elif command == "lock":
        system.lock()
    elif command == "screen-saver":
        system.screen_saver()
    elif command == "sleep":
        system.sleep()
