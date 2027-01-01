"""Puts the website together in build/site. GitHub Pages serves it.

site/pages/NAME.html      /NAME/           a page: `name: value` lines, a line of three dashes, its HTML
site/guides/NAME.md       /guides/NAME/    a text: the same lines, then Markdown. site/blog works the same way
site/phones.json          /phones/ID/      one page for each phone, and phones.js for the finder
CHANGELOG.md              /news/
docs/PRIVACY.md           /privacy/

It also writes the demo as it is now, the pictures that are shown, a sitemap, a feed and llms.txt.

python3 tools/site.py [FOLDER]"""
import html
import json
import os
import re
import shutil
import struct
import subprocess
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dekko import __version__ as VERSION, config, demo, icons, pages as parts_of_pages  # noqa: E402
from indexnow import KEY  # noqa: E402

SITE, MEDIA = ROOT / "site", ROOT / "docs/media"
HOME = "https://dekko.aroice.in"
REPOSITORY = "https://github.com/Aryan-Techie/phonebox-dekko"
CODE = REPOSITORY + "/blob/main/"
# the ids that aryantechie.com and aroice.in give themselves, so that search engines see one person and one maker on all of the sites
MAKER = {"@type": "Person", "@id": "https://aryantechie.com/#person", "name": "Aryan Techie", "url": "https://aryantechie.com"}
STUDIO = {"@type": "Organization", "@id": "https://aroice.in/#organization", "name": "AROICE", "url": "https://aroice.in"}
KINDS = {"guides": "Guides", "blog": "Blog"}


# ---- Markdown, as far as the guides, the changelog and the privacy page use it

def link(match, base):
    text, target = match[1], match[2]
    if "://" not in target and not target.startswith(("/", "#")):
        target = base + target
    return f'<a href="{target}">{text}</a>'


def words(text, base=CODE):
    """Markdown inside a line. What stands in backticks stays as it is."""
    kept = []
    text = re.sub(r"`([^`]+)`", lambda code: kept.append(html.escape(code[1], quote=False)) or f"\0{len(kept) - 1}\0", text)
    text = re.sub(r"&(?!\w+;)", "&amp;", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"\*(.+?)\*", r"<i>\1</i>", text)
    text = re.sub(r"(?<!!)\[([^\]]+)\]\(([^)]+)\)", lambda match: link(match, base), text)
    return re.sub(r"\0(\d+)\0", lambda place: f"<code>{kept[int(place[1])]}</code>", text)


def anchor(text):
    return re.sub(r"[^a-z0-9]+", "-", re.sub(r"<[^>]+>|&\w+;|['’]", "", text).lower()).strip("-")


def size(path):
    """Width and height of a WebP, PNG or JPEG, so that a page does not jump when they arrive."""
    data = path.read_bytes()
    if data[:4] == b"\x89PNG":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        at = 2
        while data[at + 1] not in (0xC0, 0xC1, 0xC2):
            at += 2 + struct.unpack(">H", data[at + 2:at + 4])[0]
        height, width = struct.unpack(">HH", data[at + 5:at + 9])
        return width, height
    if data[12:16] == b"VP8X":
        return 1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little")
    if data[12:16] == b"VP8L":
        bits = int.from_bytes(data[21:25], "little")
        return (bits & 0x3FFF) + 1, (bits >> 14 & 0x3FFF) + 1
    return tuple(value & 0x3FFF for value in struct.unpack("<HH", data[26:30]))


def picture(name, about, words_under="", lazy=True):
    width, height = size(MEDIA / name)
    under = f"<figcaption>{words_under}</figcaption>" if words_under else ""
    return f'<figure><img src="/media/{name}" width="{width}" height="{height}" alt="{html.escape(about)}"{" loading=lazy" if lazy else ""}>{under}</figure>'


def markdown(text, base=CODE):
    out, lines = [], text.strip("\n").split("\n")

    def take(belongs):
        taken = []
        while lines and belongs(lines[0]):
            taken.append(lines.pop(0))
        return taken

    while lines:
        line = lines[0]
        if not line.strip():
            lines.pop(0)
        elif line.startswith("```"):
            lines.pop(0)
            code = "\n".join(take(lambda each: not each.startswith("```")))
            lines.pop(0)
            out.append(f"<pre tabindex=\"0\"><code>{html.escape(code, quote=False)}</code></pre>")
        elif head := re.match(r"(#{2,4}) (.+)", line):
            lines.pop(0)
            text = words(head[2], base)
            out.append(f'<h{len(head[1])} id="{anchor(text)}">{text}</h{len(head[1])}>')
        elif line.startswith("|"):
            rows = [[words(cell.strip(), base) for cell in re.split(r"(?<!\\)\|", row.strip()[1:-1])] for row in take(lambda each: each.startswith("|"))]
            top = "".join(f'<th scope="col">{cell}</th>' if cell else "<td></td>" for cell in rows[0])
            rest = "".join("<tr>" + f'<th scope="row">{row[0]}</th>' + "".join(f"<td>{cell}</td>" for cell in row[1:]) + "</tr>" for row in rows[2:])
            out.append(f'<div class="table" tabindex="0"><table>{f"<tr>{top}</tr>" if any(rows[0]) else ""}{rest}</table></div>')
        elif line.startswith("> "):
            out.append(f"<blockquote><p>{words(' '.join(each[2:] for each in take(lambda each: each.startswith('>'))), base)}</p></blockquote>")
        elif re.match(r"- |\d+\. ", line):
            first = re.match(r"\d+", line)      # a list goes on after a command between its steps
            start = f' start="{first[0]}"' if first and first[0] != "1" else ""
            kind, items = ("ul", r"- ") if line.startswith("- ") else ("ol", r"\d+\. "), []
            for each in take(lambda each: re.match(kind[1], each) or each.startswith("  ")):
                if re.match(kind[1], each):
                    items.append([re.sub(kind[1], "", each, count=1)])
                else:
                    items[-1].append(each.strip())
            out.append(f"<{kind[0]}{start}>" + "".join(f"<li>{words(' '.join(item), base)}</li>" for item in items) + f"</{kind[0]}>")
        elif shown := re.match(r'!\[([^\]]*)\]\(([^ )]+)(?: "([^"]+)")?\)$', line):
            lines.pop(0)
            out.append(picture(shown[2], shown[1], words(shown[3] or "", base)))
        elif line.startswith("<"):
            out.append("\n".join(take(lambda each: each.strip())))
        else:
            out.append(f"<p>{words(' '.join(take(lambda each: each.strip() and not re.match(r'(#{2,4} |[|>]|```|- |<(?!a|b|i|code))', each))), base)}</p>")
    return "\n".join(out)


def news(changelog):
    """The versions, newest first, without the title of the file."""
    text = changelog.split("\n", 1)[1]
    text = re.sub(r"^## (\S+) \((.+)\)$", lambda one: f'<h2 id="v{one[1]}">{one[1]} <small>{when(one[2])}</small></h2>\n', text, flags=re.M)
    return markdown(text)


# ---- pages

def when(day):
    """2026-12-25 as people say it."""
    if not re.fullmatch(r"\d{4}-\d\d-\d\d", day):
        return day
    day = date.fromisoformat(day)
    return f"{day.day} {day:%B %Y}"


def read(path):
    """The lines on top of a file as a dictionary, and the rest."""
    top, body = path.read_text(encoding="utf-8").split("\n---\n", 1)
    return dict(line.split(": ", 1) for line in top.splitlines()), body


def fill(template, parts):
    """One pass, so that nothing in a text is taken for a place to fill."""
    return re.sub(r"\{(\w+)\}", lambda place: str(parts[place[1]]), (SITE / "parts" / (template + ".html")).read_text(encoding="utf-8"))


def facts(*things):
    """What search engines read: schema.org, as they ask for it."""
    return "".join(f'<script type="application/ld+json">{json.dumps({"@context": "https://schema.org", **thing}, ensure_ascii=False).replace("</", "<" + chr(92) + "/")}</script>\n' for thing in things)


def crumbs(*steps):
    return {"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": at, "name": name, "item": HOME + where} for at, (name, where) in enumerate((("Dekko", "/"), *steps), 1)]}


def modules(page):
    """Every module that the scripts of a page lead to. The browser is told at once, and need not find them one behind the other."""
    found, open_ = [], re.findall(r'<script type="module" src="/?([\w-]+\.js)"', page)
    while open_:
        for name in re.findall(r"^import .*?from '\./([\w-]+\.js)'", (SITE / open_.pop(0)).read_text(encoding="utf-8"), flags=re.M):
            if name not in found:
                found.append(name)
                if (SITE / name).exists():      # phones.js is made here
                    open_.append(name)
    return "".join(f'<link rel="modulepreload" href="/{name}">\n' for name in found)


def early(name):
    """The line that loads a style, a font or a picture before the page asks for it. A phone gets the small picture, where there is one."""
    if name.endswith(".woff2"):
        return f'<link rel="preload" href="/{name}" as="font" type="font/woff2" crossorigin>\n'
    if name.endswith(".css"):
        return f'<link rel="stylesheet" href="/{name}">\n'
    small = name.replace(".webp", "-small.webp")
    if not (SITE / small).exists():
        return f'<link rel="preload" href="/{name}" as="image">\n'
    return f'<link rel="preload" href="/{name}" as="image" media="not all and (pointer: coarse)">\n<link rel="preload" href="/{small}" as="image" media="(pointer: coarse)">\n'


def write(out, where, body, title, description, share="media/social-preview.png", kind="website", data=(), look="", scripts="", extra=(), colour="#0b0b0b"):
    """`where` is the address, such as /guides/standby/. `extra`: styles, fonts and pictures that only this page has, loaded before its first picture. `colour`: what a phone's browser paints around the page."""
    first = "".join(early(name) for name in extra)
    if lit := re.search(r'data-lit="(#\w+)"', body):      # the page has a field of colour, and the bar over it, too
        look, colour = f'{look} light" style="--lit:{lit[1]}', lit[1]
    active = {key: ' aria-current="page"' if where.startswith(f"/{key}/") else "" for key in ("features", "phones", "guides", "blog", "questions", "about", "try")}
    parts = {"title": html.escape(title), "description": html.escape(description), "address": HOME + where, "share": f"{HOME}/{share}", "share_wide": "1200" if "/share/" in share else "1280", "share_high": "630" if "/share/" in share else "640", "kind": kind, "colour": colour, "class": look, "modules": first + modules(body + scripts), "data": facts(*data), "body": body, "foot": fill("foot", {}), "stars": stars(), "scripts": scripts, **{"on_" + key: value for key, value in active.items()}}
    path = out / where.strip("/") / "index.html" if not where.endswith(".html") else out / where.strip("/")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(fill("frame", parts), encoding="utf-8")


def changed(*names):
    """The day of the last commit that touched one of these files. Nothing without git or its history: a wrong day is worse than none."""
    told = subprocess.run(["git", "log", "-1", "--format=%cs", "--", *names], cwd=ROOT, capture_output=True, text=True, check=False)
    return told.stdout.strip()


def stars():
    """How many stars the repository has, for the buttons. No visitor asks GitHub for it: .github/workflows/site.yml does, before it builds, and it builds again when somebody gives one. Everywhere else it is the number that was last written down."""
    told = os.environ.get("DEKKO_STARS", "").strip()
    number = int(told if told.isdecimal() else (SITE / "stars.txt").read_text(encoding="utf-8"))
    return str(number) if number < 1000 else f"{number // 100 / 10:g}k"


def share_picture(name):
    """The picture that goes with a link to a page, if one was made for it (tools/share.mjs)."""
    return f"media/share/{name}.jpg" if (MEDIA / "share" / (name + ".jpg")).exists() else "media/social-preview.png"


def questions(body):
    """The questions and answers of a page, for search engines."""
    asked = re.findall(r"<dt>(.+?)</dt>\s*<dd>(.+?)</dd>", body, flags=re.S)
    plain = lambda text: html.unescape(re.sub(r"<[^>]+>", "", text)).strip()  # noqa: E731
    return {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": plain(q), "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for q, a in asked]}


def texts(kind):
    """The guides or the blog, newest first or in the order they are given."""
    found = []
    for path in (SITE / kind).glob("*.md"):
        top, body = read(path)
        found.append({**top, "id": path.stem, "where": f"/{kind}/{path.stem}/", "kind": kind, "body": body})
    return sorted(found, key=lambda one: (int(one.get("order", 99)), one["title"])) if kind == "guides" else sorted(found, key=lambda one: (one["date"], int(one.get("order", 0))), reverse=True)      # `order` is for two of the same day


def article(out, one, others):
    body = markdown(one["body"], base="/guides/")
    minutes = max(1, round(len(re.sub(r"<[^>]+>", " ", body).split()) / 220))
    heads = re.findall(r'<h2 id="([^"]+)">(.+?)</h2>', body)
    contents = "".join(f'<a href="#{name}">{text}</a>' for name, text in heads) if len(heads) > 2 else ""
    near = [two for name in one.get("next", "").split() for two in others if two["id"] == name] or [two for two in others if two["id"] != one["id"]][:3]
    after = "".join(f'<li><a href="{two["where"]}">{html.escape(two["title"])}</a></li>' for two in near)
    changed = one.get("updated", one["date"])
    line = f'<time datetime="{one["date"]}">{when(one["date"])}</time>, {minutes} minute{"s" if minutes > 1 else ""} to read' if one["kind"] == "blog" else f'Checked on <time datetime="{changed}">{when(changed)}</time>'
    data = [{"@type": "BlogPosting" if one["kind"] == "blog" else "Article", "headline": one["title"], "description": one["description"], "datePublished": one["date"], "dateModified": changed, "author": MAKER, "publisher": STUDIO, "mainEntityOfPage": HOME + one["where"], "image": f'{HOME}/{share_picture(one["id"])}'}, crumbs((KINDS[one["kind"]], f'/{one["kind"]}/'), (one["title"], one["where"]))]
    if "<dt>" in body:
        data.append(questions(body))
    text = fill("article", {"heading": html.escape(one.get("heading", one["title"])), "answer": words(one["answer"], base="/guides/"), "body": body, "contents": contents, "after": after, "line": line, "stand": stand(one.get("shows", "keys")), "long": ' class="long"' if len(one.get("heading", one["title"])) > 30 else "", "more": f'/{one["kind"]}/', "more_name": f'All {"posts" if one["kind"] == "blog" else "guides"}'})
    write(out, one["where"], text, one.get("tab", one["title"]), one["description"], share_picture(one["id"]), "article", data, "inner")


def listed(kind, all_):
    return "".join(f'<li><a href="{one["where"]}"><h2>{html.escape(one["title"])}</h2><p>{words(one.get("short", one["description"]))}</p></a></li>' for one in all_ if one["kind"] == kind)


def feed(all_):
    entries = "".join(f'<entry><title>{html.escape(one["title"])}</title><link href="{HOME}{one["where"]}"/><id>{HOME}{one["where"]}</id><updated>{one.get("updated", one["date"])}T00:00:00Z</updated><summary>{html.escape(one["description"])}</summary></entry>' for one in sorted(all_, key=lambda one: (one.get("updated", one["date"]), one["kind"] == "blog" and int(one.get("order", 0))), reverse=True))
    newest = max((one.get("updated", one["date"]) for one in all_), default="2026-12-25")
    return f'<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title>Dekko</title><subtitle>New jobs for old phones</subtitle><link href="{HOME}/feed.xml" rel="self"/><link href="{HOME}/"/><id>{HOME}/</id><updated>{newest}T00:00:00Z</updated><author><name>Aryan Techie</name></author>{entries}</feed>\n'


WEBSITE = {"@type": "WebSite", "@id": HOME + "/#website", "name": "Dekko", "url": HOME + "/", "inLanguage": "en", "publisher": STUDIO}
FILM = {"@type": "VideoObject", "name": "What is Dekko?", "description": "One minute about the phone in your drawer, and what it does beside your keyboard: apps, music, a light for the microphone, AI agents and tasks.", "thumbnailUrl": HOME + "/front/film.webp", "uploadDate": "2026-12-27T20:00:00+05:30", "duration": "PT1M", "contentUrl": HOME + "/media/film.mp4", "embedUrl": "https://www.youtube.com/embed/4suhvHVU5N0", "sameAs": "https://www.youtube.com/watch?v=4suhvHVU5N0", "about": {"@id": HOME + "/#app"}}
APP = {"@type": "SoftwareApplication", "@id": HOME + "/#app", "name": "Dekko", "applicationCategory": "UtilitiesApplication", "operatingSystem": "macOS 14 or later, Windows 10 or later, Linux, with a phone or tablet that has Android 5, iOS 15.4 or later", "softwareVersion": VERSION, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "license": "https://opensource.org/license/mit", "url": HOME + "/", "downloadUrl": HOME + "/#install", "codeRepository": REPOSITORY, "releaseNotes": HOME + "/news/", "image": HOME + "/media/social-preview.png", "description": "Turns an old iPhone, iPad or Android phone into a touch panel for a Mac, a Windows PC or a Linux computer: apps, music, tasks, meetings and a clock, beside the keyboard.", "author": MAKER, "publisher": STUDIO}


def working_phone(out):
    """The demo with the apps of the pictures in the README. Their icons are in site/tiles, for this website only: Dekko itself ships none."""
    own = json.loads((ROOT / "tools/pictures.json").read_text(encoding="utf-8"))
    chosen = config.check({**json.loads(demo.source("config.json")), "browsers": own["browsers"], "shortcuts": own["shortcuts"]})
    out.write_text(demo.render(chosen, icons.pictures(chosen, folder=SITE / "tiles")), encoding="utf-8")


def clock(out):
    """Standby in a file for PhoneBox's Import button, one for each language Dekko speaks. site/clock.js writes the visitor's own choice into it."""
    out.mkdir(parents=True, exist_ok=True)
    plain = {"radius": 0, "padding": 0, "border": False, "shadow": False}
    for locale in ["en", *sorted(path.stem for path in parts_of_pages.WORDS_DIR.glob("*.json"))]:
        text = f"<!-- Standby, a page of Dekko's: {REPOSITORY} -->\n" + parts_of_pages.build_alone(locale)
        widget = {"type": "html", "x": 0, "y": 0, "w": 12, "h": 6, "options": {"name": "Dekko", "html": text, "transparent": True, "swipe": True}, "appearance": plain}
        page = {"title": "Standby", "icon": "🌙", "enabled": True, "appearance": {"pagePadding": 0, "gap": 0}, "widgets": [widget]}
        name = "dekko-clock.json" if locale == "en" else f"dekko-clock-{locale}.json"
        (out / name).write_text(json.dumps({"phonebox": "pages", "version": 1, "pages": [page]}, ensure_ascii=False), encoding="utf-8")


STANDS = {"keys": "#ffb84a", "controls": "#c9ced6", "music": "#ff8a5c", "lyrics": "#86cdbf", "live": "#ff5d50", "tasks": "#8fd3a4", "agents": "#c4b1f5", "standby": "#9fb0ff", "month": "#9fb0ff", "theme": "#f2a7b5", "off": "#d8d6cf"}      # what the phone shows at the opening of a page, and the colour of the field around it


def keys():
    """The apps of the working phone as keys that lie on the page, for the front page."""
    own = json.loads((ROOT / "tools/pictures.json").read_text(encoding="utf-8"))["shortcuts"]
    rocket = re.search(r"rocket: '(.+?)'", (ROOT / "pages/shared/glyphs.js").read_text(encoding="utf-8"))[1]
    out = []
    for name in (one["name"] for one in own["grid"] + own["dock"]):
        tile = name.lower().replace(" ", "-")
        face = f'<img src="/tiles/{tile}.webp" width="168" height="168" alt="">' if (SITE / "tiles" / f"{tile}.webp").exists() else f'<svg viewBox="0 0 24 24" aria-hidden="true">{rocket}</svg>'
        out.append(f'<button type="button" data-app="{name}" aria-pressed="false">{face}<span>{name}</span></button>')
    half = (len(out) + 1) // 2
    return "<div>" + "".join(out[:half]) + "</div>\n    <div>" + "".join(out[half:]) + "</div>"


def stand(name, live=False):
    """The phone on its stand, for the opening of a page (tools/front.py makes the pictures). With `live` the panel works in it (site/live.js)."""
    panel = '<div id="phone"><iframe id="demo" title="Dekko on a phone, working"></iframe><div id="glass"></div></div>' if live else ""
    return f'<div class="stand" data-lit="{STANDS[name]}"><i class="wire"></i><picture><source media="(max-width: 899px)" srcset="/stand/{name}-hand.webp"><img src="/stand/{name}.webp" alt="" loading="lazy" fetchpriority="high"></picture>{panel}</div>'


def build(out):
    from phones import index, phone_pages      # beside this file

    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(SITE, out, ignore=shutil.ignore_patterns("pages", "parts", "guides", "blog", "phones.json", "stars.txt", ".DS_Store"))
    all_ = texts("guides") + texts("blog")
    phones = json.loads((SITE / "phones.json").read_text(encoding="utf-8"))
    for path in sorted((SITE / "pages").glob("*.html")):
        top, body = read(path)
        name = path.stem
        body = body.replace("<!-- changelog -->", news((ROOT / "CHANGELOG.md").read_text(encoding="utf-8")))
        body = body.replace("<!-- privacy -->", markdown((ROOT / "docs/PRIVACY.md").read_text(encoding="utf-8").split("\n", 1)[1], CODE + "docs/"))
        body = body.replace("<!-- phones -->", index(phones)).replace("<!-- how many phones -->", str(len(phones))).replace("<!-- stars -->", stars()).replace("<!-- keys -->", keys() if name == "index" else "")
        body = re.sub(r"<!-- stand (\w+)( live)? -->", lambda found: stand(found[1], bool(found[2])), body)
        for kind in KINDS:
            body = body.replace(f"<!-- {kind} -->", listed(kind, all_))
        where = {"index": "/", "404": "/404.html"}.get(name, f"/{name}/")
        data = [WEBSITE, APP, FILM] if name == "index" else [APP] if name == "features" else [questions(body)] if name == "questions" else []
        if name not in ("index", "404"):
            data.append(crumbs((top.get("name", top["title"]), where)))
        write(out, where, body, top["title"], top["description"], share_picture(name), "website", data, top.get("class", "inner"), top.get("scripts", ""), top.get("extra", "").split(), top.get("colour", "#0b0b0b"))
    for one in all_:
        article(out, one, all_)
    (out / "phones.js").write_text("export default " + json.dumps(phones, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    phone_pages(out, phones, write, fill, crumbs, share_picture, stand)
    working_phone(out / "demo.html")
    clock(out / "clock")

    pages = sorted("/" + str(path.parent.relative_to(out)).strip(".") for path in out.rglob("index.html"))
    pages = ["/" if name == "/" else name + "/" for name in pages]
    dated = {one["where"]: one.get("updated", one["date"]) for one in all_}
    phones_changed = changed("site/phones.json")
    also = {"news": ["CHANGELOG.md"], "privacy": ["docs/PRIVACY.md"], "phones": ["site/phones.json"], "guides": ["site/guides"], "blog": ["site/blog"]}      # what else a page is made of
    for name in pages:
        if name not in dated:
            page = name.strip("/") or "index"
            dated[name] = phones_changed if page.startswith("phones/") else changed(f"site/pages/{page}.html", *also.get(page, []))
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(f"<url><loc>{HOME}{name}</loc>" + (f"<lastmod>{dated[name]}</lastmod>" if dated[name] else "") + "</url>" for name in pages) + "</urlset>\n", encoding="utf-8")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {HOME}/sitemap.xml\n", encoding="utf-8")
    (out / "feed.xml").write_text(feed(all_), encoding="utf-8")
    (out / f"{KEY}.txt").write_text(KEY, encoding="utf-8")
    (out / "llms.txt").write_text((SITE / "parts/llms.txt").read_text(encoding="utf-8").replace("{texts}", "\n".join(f'- [{one["title"]}]({HOME}{one["where"]}): {one["description"]}' for one in all_)), encoding="utf-8")

    (out / "media").mkdir()
    shown = set(re.findall(r"media/((?:share/)?[\w-]+\.\w+)", "".join(path.read_text(encoding="utf-8") for path in [*out.rglob("*.html"), *out.glob("*.js")] if path.name != "demo.html")))
    for name in shown:
        (out / "media" / name).parent.mkdir(exist_ok=True)
        shutil.copy(MEDIA / name, out / "media" / name)


if __name__ == "__main__":
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "build" / "site")
    build(folder)
    print(folder)
