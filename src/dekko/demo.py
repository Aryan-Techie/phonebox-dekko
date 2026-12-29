"""Builds the demo: every page in one HTML file, with an invented computer behind it. It needs no phone, no PhoneBox, no
config and no network."""
import base64
import json
import re
from pathlib import Path

from . import config, icons, pages, settings
from .computer import computer

ROOT = Path(__file__).resolve().parents[2]
DEMO_DIR = ROOT / "demo"
LOGO = DEMO_DIR / "logo.webp"


def build(out=None, file=None):
    out = Path(out or (ROOT / "build" if (ROOT / ".git").exists() else computer.CACHE) / "demo.html")
    if file:      # somebody's own settings, still on an invented computer
        chosen = config.load(file)
        html = render_own(chosen, icons.pictures(chosen, folder=config.ICONS_DIR))
    else:
        chosen = config.check(json.loads(source("config.json")))
        html = render(chosen, icons.pictures(chosen, folder=DEMO_DIR / "icons"))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    return out


def render_own(chosen, pictures, behind=None):
    """Somebody's own settings, in the colours and before the wallpaper their desktop has right now, or before the pictures of their PhoneBox (`behind`)."""
    if chosen["theme"] != "desktop":
        return render(chosen, pictures, behind=behind)
    return render({**chosen, "theme": computer.colours() or "dekko"}, pictures, behind=behind, wallpaper=computer.wallpaper() if chosen["wallpaper"] is True else None)


def render(chosen, pictures, songs=(), wallpaper=None, behind=None):
    """The whole demo as one HTML text, with these settings and icons. The settings page shows it as its preview."""
    roboto = "data:font/woff2;base64," + base64.b64encode((DEMO_DIR / "roboto.woff2").read_bytes()).decode()
    font_face = '@font-face { font-family: "Dekko Demo"; font-weight: 100 900; src: url(dekko:font) format("woff2"); }\n'      # panel.js puts it in
    covers = {path.stem: icons.data_uri(path) for path in (DEMO_DIR / "covers").iterdir()}
    inside = source("inside.js").replace("__LINES__", pages.script_json({song["title"]: song["lines"] for song in songs if song.get("lines")}))
    built = pages.build_pages(chosen, pictures, font=(font_face, '"Dekko Demo", sans-serif'), head=f"<script>\n{inside}</script>\n", behind=settings.behind(chosen, {"display": {"theme": (behind or {}).get("theme")}}))
    commands = pages.script_json([item["id"] for item in config.tiles(chosen) if "run" in item or "shortcut" in item])
    presses = pages.script_json([item["id"] for item in config.tiles(chosen) if "keys" in item])
    names = [page["id"].removeprefix(settings.PREFIX) for page in settings.wanted(chosen, built)["pages"]]
    shown, once = share({name: built[name] for name in names})
    parts = {
        "__LOGO__": icons.data_uri(LOGO),
        "__CSS__": source("demo.css"),
        "__FONT__": pages.script_json(roboto),
        "__PRELUDE__": pages.script_json(source("prelude.html")),
        "__PAGES__": pages.script_json(shown),
        "__ONCE__": pages.script_json(once),
        "__SHORTCUTS__": pages.script_json([item["id"] for item in settings.wanted(chosen, built)["shortcuts"]]),
        "__THEMES__": pages.script_json(pages.themes()),
        "__BEHIND__": pages.script_json(behind),
        "__MAC__": source("mac.js").replace("__COMMANDS__", commands).replace("__KEYS__", presses).replace("__UNDATED__", pages.script_json(chosen["tasks"]["from"] != "todoist")).replace("__NAMES__", pages.script_json(chosen["stopwatch"]["names"])).replace("__COVERS__", pages.script_json(covers)).replace("__SONGS__", pages.script_json(list(songs))).replace("__WALLPAPER__", pages.script_json(wallpaper)),
        "__PANEL__": source("panel.js"),
    }
    # one pass, so that nothing in a user's own names is taken for a place to fill
    return re.sub("|".join(parts), lambda place: parts[place.group()], source("index.html"))


def share(built):
    """What several pages have in them, such as Controls, once: ({page: html with places to fill}, [what goes there]). The website is lighter for it."""
    once = []
    for html in built.values():
        inside = json.loads(re.search(r"^const LAYERS = (.*);$", html, re.M)[1])["pages"]
        once += [text for text in [html.split(f"\n{pages.SEAM}\n")[1], *map(pages.script_json, inside.values())] if text not in once]
    for i, text in enumerate(once):
        built = {name: html.replace(text, f"dekko:once:{i};") for name, html in built.items()}
    return built, once


def source(name):
    return (DEMO_DIR / name).read_text(encoding="utf-8")
