"""./dekko and its commands."""
import argparse
import getpass
import shutil
import subprocess
import sys

from . import __version__, config, demo, installer, phonebox


def main(words=None):
    parser = argparse.ArgumentParser(prog="dekko", description="A calm phone deck for your Mac, on top of PhoneBox.")
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", metavar="command", required=True)

    command = commands.add_parser("demo", help="see every page in your browser; needs no phone and no PhoneBox")
    command.add_argument("--build-only", action="store_true", help="write the page and do not open it")
    command.add_argument("--out", metavar="FILE", help="where to write it (build/demo.html)")

    command = commands.add_parser("install", help="install, or bring everything up to date after a change")
    command.add_argument("--recommended", action="store_true", help="also set the PhoneBox display settings Dekko looks best with")
    command.add_argument("--dry-run", action="store_true", help="only say what would change")
    command.add_argument("--untested", action="store_true", help="go on with a PhoneBox version Dekko was not tested with")

    commands.add_parser("status", help="say what is installed and running")
    commands.add_parser("token", help="save your Todoist token for the Tasks page")

    command = commands.add_parser("uninstall", help="take Dekko out of PhoneBox and off this Mac")
    command.add_argument("--dry-run", action="store_true", help="only say what would change")
    command.add_argument("--purge", action="store_true", help="also delete your config, token and backups")
    command.add_argument("--without-phonebox", action="store_true", help="when PhoneBox is gone from this Mac: stop and delete Dekko's own programs only")

    options = parser.parse_args(words)
    try:
        return run(options)
    except (config.ConfigError, installer.InstallError, phonebox.PhoneBoxError) as error:
        print(error, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130


def run(options):
    if options.command == "demo":
        page = demo.build(options.out)
        print(page)
        if not options.build_only:
            subprocess.run(["open", str(page)], check=False)
    elif options.command == "install":
        if not config.CONFIG_FILE.exists():
            config.CONFIG_DIR.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(installer.ROOT / "config.example.json", config.CONFIG_FILE)
            print(f"Made {installer.tilde(config.CONFIG_FILE)} from the example. Put your own apps in it, then run ./dekko install again.")
            return 0
        installer.install(options.recommended, options.untested, options.dry_run)
    elif options.command == "status":
        installer.status()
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
