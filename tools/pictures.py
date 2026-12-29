"""Builds the demo for the pictures in docs/media: the demo's settings with the shortcuts and the song of
tools/pictures.json, and the icons this computer has for them. Icons and covers belong to their makers, so they are in the
pictures only and not in this repository. The folder DEKKO_ICONS holds one for each website, by name, and the cover in
covers/. Without them a drawn tile is shown, and the demo's own songs.

python3 tools/pictures.py FILE [--notes: the tasks are from a folder of notes] [--pages: with further pages of tiles] [--behind: with a photo behind the pages, as if it were chosen in PhoneBox] [--kde or --gnome: the apps of such a desktop,
their icons in DEKKO_ICONS/kde/ or DEKKO_ICONS/gnome/]"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dekko import config, demo, icons  # noqa: E402
from dekko.computer import computer  # noqa: E402

own = json.loads((ROOT / "tools/pictures.json").read_text(encoding="utf-8"))
song, desktops, more = own.pop("song"), own.pop("desktops"), own.pop("more")
if "--pages" in sys.argv:
    own["shortcuts"]["more"] = more
desktop = next((name for name in desktops if f"--{name}" in sys.argv), None)
if desktop:
    own["shortcuts"] = {part: [{"name": name, "url": f"https://{name.lower().replace(' ', '-')}.example.com"} for name in names] for part, names in desktops[desktop].items()}
chosen = config.check({**json.loads(demo.source("config.json")), **own})
chosen["standby"]["quotes"] = chosen["standby"]["quotes"][:1]      # otherwise each picture shows another one
if "--notes" in sys.argv:
    chosen["tasks"].update({"from": "notes", "notes": "~/Notes"})
behind = None
if "--behind" in sys.argv:
    chosen["wallpaper"] = "phonebox"
    behind = {"theme": "graphite", "pictures": {"": {"picture": icons.data_uri(ROOT / "tools/scenes/mountains.webp"), "dim": 45, "place": "50% 50%"}}}
helper = computer.build_tools(chosen, dry_run=True)
folder = Path(os.environ.get("DEKKO_ICONS", ROOT / "build" / "icons")).expanduser()
covers = icons.icon_files(folder / "covers")
if desktop:
    folder /= desktop
songs = [{**song, "cover": icons.data_uri(covers[0])}] if covers else []
Path(sys.argv[1]).write_text(demo.render(chosen, icons.pictures(chosen, helper, folder=folder), songs, behind=behind), encoding="utf-8")
