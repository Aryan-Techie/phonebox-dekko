"""./dekko and its commands."""
import argparse
import getpass
import json
import sys
from pathlib import Path

from . import __version__, config, dashboard, demo, icons, installer, pair, phonebox, updates
from .computer import computer


def main(words=None):
    parser = argparse.ArgumentParser(prog="dekko", description="A calm phone deck for your Mac, Linux or Windows PC, on top of PhoneBox.")
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", metavar="command", required=True)

    command = commands.add_parser("demo", help="see every page in your browser; needs no phone and no PhoneBox")
    command.add_argument("--build-only", action="store_true", help="write the page and do not open it")
    command.add_argument("--out", metavar="FILE", help="where to write it")
    command.add_argument("--config", metavar="FILE", help="with your settings, or a copy you try something in; apps get a drawn tile")

    command = commands.add_parser("check", help="say whether config.json, or a copy of it, is right; needs no PhoneBox and changes nothing")
    command.add_argument("file", nargs="?", metavar="FILE", help="another file than your config.json")

    command = commands.add_parser("install", help="install, or bring everything up to date after a change")
    command.add_argument("--recommended", action="store_true", help="also set the PhoneBox display settings Dekko looks best with")
    command.add_argument("--dry-run", action="store_true", help="only say what would change")
    command.add_argument("--untested", action="store_true", help="go on with a PhoneBox version Dekko was not tested with")

    command = commands.add_parser("settings", help="change apps, icons and everything else on a page in your browser")
    command.add_argument("--no-open", action="store_true", help="print the address and do not open it")

    command = commands.add_parser("pair", help="show Dekko on an iPhone, an iPad or any other browser")
    command.add_argument("--yes", action="store_true", help="turn PhoneBox's browser panel on without asking")

    command = commands.add_parser("icons", help="say where each icon comes from, and how to use your own")
    command.add_argument("--open", action="store_true", help="also open the icons folder and macosicons.com")

    command = commands.add_parser("status", help="say what is installed and running")
    command.add_argument("--json", action="store_true", help="for a script: the same as JSON")

    command = commands.add_parser("update", help="say what is new, and get it after your yes")
    command.add_argument("version", nargs="?", help="only this one, or nothing")
    command.add_argument("--check", action="store_true", help="only say whether there is something new")
    command.add_argument("--yes", action="store_true", help="do not ask; for a script")

    command = commands.add_parser("rollback", help="go back to the version before the last update")
    command.add_argument("--yes", action="store_true", help="do not ask; for a script")

    commands.add_parser("token", help="save your Todoist token for the Tasks page")

    command = commands.add_parser("uninstall", help="take Dekko out of PhoneBox and off this computer")
    command.add_argument("--dry-run", action="store_true", help="only say what would change")
    command.add_argument("--purge", action="store_true", help="also delete your config, icons, token and backups")
    command.add_argument("--without-phonebox", action="store_true", help="when PhoneBox is gone from this computer: stop and delete Dekko's own programs only")

    if computer.NAME == "PC" and (words or sys.argv[1:]) == ["settle"]:      # only for install.ps1, so not in the list
        computer.settle(__version__)
        return 0

    options = parser.parse_args(words)
    for stream in filter(None, (sys.stdout, sys.stderr)):      # there is neither when the Start menu starts this
        stream.reconfigure(encoding="utf-8", line_buffering=True)      # in order with what a program we start says, into a file as well
    try:
        return run(options)
    except (config.ConfigError, installer.InstallError, phonebox.PhoneBoxError) as error:
        print(error, file=sys.stderr) if sys.stderr else computer.complain(str(error))
        return 1
    except KeyboardInterrupt:
        return 130


def run(options):
    if options.command == "demo":
        page = demo.build(options.out, options.config)
        print(page)
        if not options.build_only:
            computer.open(page)
    elif options.command == "check":
        chosen = config.load(options.file or config.CONFIG_FILE)
        icons.check_glyphs(chosen)
        print(f"{installer.tilde(Path(options.file).resolve() if options.file else config.CONFIG_FILE)} is fine: "
              f"{len(chosen['shortcuts']['grid'])} in the grid, {len(chosen['shortcuts']['dock'])} in the dock"
              + (f", and {len(chosen['shortcuts']['more'])} more page{'s' * (len(chosen['shortcuts']['more']) > 1)}." if chosen["shortcuts"]["more"] else "."))
    elif options.command == "install":
        if not config.CONFIG_FILE.exists():
            installer.write_private(config.CONFIG_FILE, json.dumps(computer.first_config(), indent=2, ensure_ascii=False) + "\n")
            print(f"Made {installer.tilde(config.CONFIG_FILE)}. Put your own apps in it, then run {installer.ME} install again. "
                  f"Or do all of it on a page in your browser: {installer.ME} settings")
            return 0
        installer.install(options.recommended, options.untested, options.dry_run)
    elif options.command == "settings":
        dashboard.serve(not options.no_open)
    elif options.command == "pair":
        return pair.run(phonebox.PhoneBox(config.load()["phonebox"]), options.yes)
    elif options.command == "icons":
        chosen = config.load()
        config.ICONS_DIR.mkdir(parents=True, exist_ok=True)
        print("\n".join(icons.overview(chosen, config.ICONS_DIR)))
        print(f"\nFor another icon, save a PNG or {computer.ICON_FILES[0][1:].upper()} with the shortcut's name in {installer.tilde(config.ICONS_DIR)}, such as "
              f"“{config.tiles(chosen)[0]['name']}.png”, "
              f"and run {installer.ME} install.\nhttps://macosicons.com has many, made by its community, free for personal use.")
        if options.open:
            computer.open(config.ICONS_DIR)
            computer.open("https://macosicons.com")
    elif options.command == "status":
        facts = {**installer.facts(), "newer": updates.notice()}
        print(json.dumps(facts, ensure_ascii=False, indent=2)) if options.json else installer.status(facts)
    elif options.command == "update":
        updates.update(options.yes, options.check, options.version)
    elif options.command == "rollback":
        updates.rollback(options.yes)
    elif options.command == "token":
        print("Todoist > Settings > Integrations > Developer > API token. What you paste here is not shown.")
        token = getpass.getpass("Token: ").strip()
        if not token:
            print("Nothing saved.", file=sys.stderr)
            return 1
        installer.write_private(installer.TOKEN_FILE, token + "\n")
        print(f"Saved in {installer.tilde(installer.TOKEN_FILE)}, readable only by you.")
    elif options.command == "uninstall":
        installer.uninstall(options.purge, options.dry_run, options.without_phonebox)
    return 0
