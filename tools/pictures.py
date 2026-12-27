"""Builds the demo for the pictures in docs/media: the demo's settings with the shortcuts and the song of
tools/pictures.json, and the icons this computer has for them. Icons and covers belong to their makers, so they are in the
pictures only and not in this repository. The folder DEKKO_ICONS holds one for each website, by name, and the cover in
covers/. Without them a drawn tile is shown, and the demo's own songs.

python3 tools/pictures.py FILE [--notes: the tasks are from a folder of notes] [--kde: the apps of a KDE desktop, their icons
in DEKKO_ICONS/kde/]"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dekko import config, demo, icons  # noqa: E402
from dekko.computer import computer  # noqa: E402

own = json.loads((ROOT / "tools/pictures.json").read_text(encoding="utf-8"))
song, kde = own.pop("song"), own.pop("kde")
if "--kde" in sys.argv:
    own["shortcuts"] = {part: [{"name": name, "url": f"https://{name.lower()}.example.com"} for name in names] for part, names in kde.items()}
chosen = config.check({**json.loads(demo.source("config.json")), **own})
chosen["standby"]["quotes"] = chosen["standby"]["quotes"][:1]      # otherwise each picture shows another one
if "--notes" in sys.argv:
    chosen["tasks"].update({"from": "notes", "notes": "~/Notes"})
helper = computer.build_tools(chosen, dry_run=True)
folder = Path(os.environ.get("DEKKO_ICONS", ROOT / "build" / "icons")).expanduser()
covers = icons.icon_files(folder / "covers")
if "--kde" in sys.argv:
    folder /= "kde"
songs = [{**song, "cover": icons.data_uri(covers[0])}] if covers else []
Path(sys.argv[1]).write_text(demo.render(chosen, icons.pictures(chosen, helper, folder=folder), songs), encoding="utf-8")
