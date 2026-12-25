"""./dekko and its commands."""
import argparse
import getpass
import json
import sys

from . import __version__, config, dashboard, demo, icons, installer, pair, phonebox
from .computer import computer


def main(words=None):
    parser = argparse.ArgumentParser(prog="dekko", description="A calm phone deck for your Mac, Linux or Windows PC, on top of PhoneBox.")
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", metavar="command", required=True)

    command = commands.add_parser("demo", help="see every page in your browser; needs no phone and no PhoneBox")
    command.add_argument("--build-only", action="store_true", help="write the page and do not open it")
    command.add_argument("--out", metavar="FILE", help="where to write it")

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

    commands.add_parser("status", help="say what is installed and running")
    commands.add_parser("update", help="get the newest version, and install it if Dekko is installed")
    commands.add_parser("token", help="save your Todoist token for the Tasks page")

    command = commands.add_parser("uninstall", help="take Dekko out of PhoneBox and off this computer")
    command.add_argument("--dry-run", action="store_true", help="only say what would change")
    command.add_argument("--purge", action="store_true", help="also delete your config, icons, token and backups")
    command.add_argument("--without-phonebox", action="store_true", help="when PhoneBox is gone from this computer: stop and delete Dekko's own programs only")

    if computer.NAME == "PC":
        commands.add_parser("settle")      # not in the list above: only for install.ps1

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
        page = demo.build(options.out)
        print(page)
        if not options.build_only:
            computer.open(page)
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
              f"“{chosen['shortcuts']['grid'][0]['name'] if chosen['shortcuts']['grid'] else chosen['shortcuts']['dock'][0]['name']}.png”, "
              f"and run {installer.ME} install.\nhttps://macosicons.com has many, made by its community, free for personal use.")
        if options.open:
            computer.open(config.ICONS_DIR)
            computer.open("https://macosicons.com")
    elif options.command == "status":
        installer.status()
    elif options.command == "update":
        installer.update()
    elif options.command == "token":
        print("Todoist > Settings > Integrations > Developer > API token. What you paste here is not shown.")
        token = getpass.getpass("Token: ").strip()
        if not token:
            print("Nothing saved.", file=sys.stderr)
            return 1
        installer.write_private(installer.TOKEN_FILE, token + "\n")
        print(f"Saved in {installer.tilde(installer.TOKEN_FILE)}, readable only by you.")
    elif options.command == "settle":
        computer.settle(__version__)
    elif options.command == "uninstall":
        installer.uninstall(options.purge, options.dry_run, options.without_phonebox)
    return 0
