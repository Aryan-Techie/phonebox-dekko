"""Builds the demo: every page in one HTML file, with an invented Mac behind it. It needs no phone, no PhoneBox, no
config and no network."""
import base64
import json
from pathlib import Path

from . import config, icons, pages, settings

ROOT = Path(__file__).resolve().parents[2]
DEMO_DIR = ROOT / "demo"


def build(out=None):
    out = Path(out or ROOT / "build" / "demo.html")
    roboto = "data:font/woff2;base64," + base64.b64encode((DEMO_DIR / "roboto.woff2").read_bytes()).decode()
    font_face = f'@font-face {{ font-family: "Dekko Demo"; font-weight: 100 900; src: url({roboto}) format("woff2"); }}\n'
    demo_config = config.check(json.loads(source("config.json")))
    built = pages.build_pages(demo_config, icons.pictures(demo_config), font=(font_face, '"Dekko Demo", sans-serif'),
                              head=f"<script>\n{source('inside.js')}</script>\n")
    shortcuts = [item["id"] for item in settings.wanted(demo_config, built)["shortcuts"]]
    parts = {
        "__CSS__": source("demo.css").replace("__ROBOTO__", roboto),
        "__PRELUDE__": pages.script_json(source("prelude.html")),
        "__PAGES__": pages.script_json({name: built[name] for name in ("tasks", "shortcuts", "music")}),
        "__SHORTCUTS__": pages.script_json(shortcuts),
        "__MAC__": source("mac.js"),
        "__PANEL__": source("panel.js"),
    }
    html = source("index.html")
    for name, text in parts.items():
        html = html.replace(name, text)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    return out


def source(name):
    return (DEMO_DIR / name).read_text(encoding="utf-8")
