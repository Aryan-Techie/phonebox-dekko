"""./dekko settings: a page in your browser that edits config.json and applies it.

It is served by this program, on 127.0.0.1 only and only while the page is open. Other websites cannot use it: every
request must name this address as its host and carry a key that is made at the start and known only to the page.
"""
import base64
import binascii
import hashlib
import json
import secrets
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import __version__, config, demo, icons, installer, notes, pages, pair, phonebox, settings, updates
from .computer import computer

FOLDER = installer.ROOT / "dashboard"
FILES = {"/": ("index.html", "text/html"), "/dashboard.css": ("dashboard.css", "text/css"), "/dashboard.js": ("dashboard.js", "text/javascript"), "/picture.js": ("picture.js", "text/javascript"),
         "/glyphs.js": ("../pages/shared/glyphs.js", "text/javascript"), "/roboto.woff2": ("../demo/roboto.woff2", "font/woff2"),
         "/logo.webp": ("../demo/logo.webp", "image/webp")}
PAGE_POLICY = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; "
               "frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
PREVIEW_POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'self'"
MOST_BYTES = 12 * 1024 * 1024
ICON_TYPES = {start: kind for start, kind in {b"\x89PNG": ".png", b"icns": ".icns", b"<svg": ".svg", b"<?xml": ".svg", b"\xff\xd8\xff": ".jpg", b"RIFF": ".webp"}.items()
              if kind in icons.FILE_TYPES}
QUIET = 180      # s without a sign from the page until the program ends, not counting sleep; a tab in the background speaks once a minute


class Dashboard:
    def __init__(self):
        self.key, self.previews, self.pictures, self.papers = secrets.token_urlsafe(24), {}, {}, {}
        self.heard, self.busy, self.helper = time.monotonic(), threading.Lock(), None
        self.ready = threading.Event()

    # ---- what the page can ask for

    def state(self, _):
        exists = config.CONFIG_FILE.exists()
        try:
            raw = json.loads(config.CONFIG_FILE.read_text(encoding="utf-8")) if exists else computer.first_config()
            if not isinstance(raw, dict):
                raise ValueError("it must be an object { }")
        except ValueError as error:
            raise config.ConfigError(f"{installer.tilde(config.CONFIG_FILE)} is not valid JSON ({error}). Correct it in a text editor, then load this page again.") from None
        apps, connected = computer.installed_apps(), self._connected()
        return {"version": __version__, "config": raw, "defaults": config.DEFAULTS, "stamp": stamp(), "file": installer.tilde(config.CONFIG_FILE), "apps": apps,
                "glyphs": icons.TILE_GLYPHS, "most": {"grid": config.GRID_MAX, "dock": config.DOCK_MAX, "more": config.MORE_MAX},
                "computer": computer.NAME, "linux": computer.NAME != "Mac", "mayAsk": computer.MAY_ASK, "iconFiles": sorted(icons.FILE_TYPES), "themes": looks(), "wallpapers": computer.WALLPAPERS,
                "installed": installer.STATE_FILE.exists(), "token": installer.TOKEN_FILE.exists(), "connected": connected, "cable": self._cable() if connected else None, "behind": self._has_behind() if connected else None,
                "vaults": [installer.tilde(Path(vault)) for vault in notes.vaults()]}

    def preview(self, asked):
        chosen = config.check(asked["config"])
        pictures = self._pictures(chosen)
        page = demo.render_own(chosen, pictures, self._behind() if chosen["wallpaper"] == "phonebox" else None)
        name = secrets.token_urlsafe(16)
        self.previews = {**dict(list(self.previews.items())[-2:]), name: page}
        return {"page": name, "stopwatch": chosen["stopwatch"]["enabled"], "tasks": chosen["tasks"]["enabled"], "agents": chosen["agents"]["enabled"], "pictures": pictures, "building": not self.ready.is_set()}

    def picture(self, asked):
        """One icon: of an app, for the list to choose from."""
        name = str(asked["app"])
        return {"icon": self._cached(name, name)}

    def save_icon(self, asked):
        """Keeps a picture the user chose, under a name of its own, so it never takes the place of another."""
        try:
            content = base64.b64decode(asked["data"], validate=True)
        except (binascii.Error, ValueError, TypeError):
            raise config.ConfigError("This picture did not arrive whole. Try again.") from None
        kind = next((ending for start, ending in ICON_TYPES.items() if content.startswith(start)), None)
        if not kind:
            raise config.ConfigError("Icons can be PNG, " + computer.ICON_FILES[0][1:].upper() + ", JPEG or WebP.")
        folder = config.ICONS_DIR / "chosen"
        path = folder / (hashlib.sha256(content).hexdigest()[:16] + kind)
        if not path.exists():
            folder.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
        if self._helper() and not icons.small(self._helper(), path):
            path.unlink()
            raise config.ConfigError("This picture cannot be read.")
        return {"path": installer.tilde(path)}

    def save_token(self, asked):
        token = str(asked["token"]).strip()
        if not token or "\n" in token:
            raise config.ConfigError("Paste the API token from Todoist's settings.")
        installer.write_private(installer.TOKEN_FILE, token + "\n")
        return {}

    def apply(self, asked):
        """Writes config.json, then does what ./dekko install does."""
        config.check(asked["config"])
        lines = []
        with self.busy:
            still_this()
            if asked["stamp"] != stamp():
                raise config.ConfigError("config.json was changed by something else in the meantime. Load this page again, so that nothing gets lost.")
            text = json.dumps(asked["config"], indent=2, ensure_ascii=False) + "\n"
            if config.CONFIG_FILE.exists() and config.CONFIG_FILE.read_text(encoding="utf-8") != text:
                installer.write_private(config.CONFIG_DIR / "config.before.json", config.CONFIG_FILE.read_text(encoding="utf-8"))
            installer.write_private(config.CONFIG_FILE, text)
            try:
                installer.install(recommended=asked.get("recommended") is True, untested=asked.get("untested") is True, say=lines.append)
                error = untested = None
            except installer.UntestedPhoneBox as problem:
                error, untested = problem.about, problem.version
            except (config.ConfigError, installer.InstallError, phonebox.PhoneBoxError) as problem:
                error, untested = str(problem), None
        return {"stamp": stamp(), "lines": lines, "problem": error, "untested": untested, "installed": installer.STATE_FILE.exists()}

    def shortcuts(self, _):
        """The names in Apple's Shortcuts app. Asked only when somebody adds one."""
        return {"names": computer.apple_shortcuts() if computer.NAME == "Mac" else []}

    def pair(self, asked):
        """What an iPhone, an iPad or any other browser needs: an address, its QR code and a one-time code."""
        box = self._box()
        if asked.get("turnOn") is True:
            with self.busy:
                pair.turn_on(box)
        return {**pair.code(box), "port": box.lan().get("port")}

    def paired(self, asked):
        answer = self._box().pairings()
        return {"paired": answer["claims"] > asked["claims"], "name": pair.newest(answer["browsers"])}

    def cancel(self, asked):
        self._box().cancel_code(asked["attempt"])
        return {}

    def answers(self, asked):
        """Which agents may ask on the phone. With an agent it changes that, at once: it is PhoneBox's own switch and stands in no config of ours."""
        box = self._box()
        if asked:
            agent, on = asked.get("agent"), asked.get("on")
            if agent not in phonebox.ASKING or not isinstance(on, bool):
                raise config.ConfigError("This page asked for something nobody knows. Load it again.")
            with self.busy:
                new, state = box.answer_for(agent, on), installer.read_state()
                hooks = {*(state.get("hooks") or ()), *([agent] if new else ())} - (set() if on else {agent})
                if state.get("version"):      # `uninstall` takes out what came through here
                    installer.write_private(installer.STATE_FILE, json.dumps({**state, "hooks": sorted(hooks)}))
        return box.answers()

    def look(self, asked):
        """Whether there is a newer version. Only the button asks GitHub, or once a day the page when it opens, if you switched that on."""
        problem = None
        try:
            if asked.get("now") is True:
                updates.newest()
            else:
                updates.look_if_wanted(config.load())
        except config.ConfigError:
            pass      # there is no config yet, or a mistake in it, which the page says elsewhere
        except installer.InstallError as error:
            problem = str(error)
        return {"newer": updates.notice(asked.get("now") is True), "problem": problem}

    def update(self, asked):
        """What `dekko update` does, for the version the page has shown. The click was the yes."""
        with self.busy:
            still_this()
            flags = {"creationflags": 0x08000000} if computer.NAME == "PC" else {}      # no black window
            done = subprocess.run([sys.executable, str(installer.ROOT / "dekko"), "update", str(asked["version"]), "--yes"], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, encoding="utf-8", errors="replace", check=False, **flags)
        return {"done": done.returncode == 0, "said": done.stdout.strip()}

    def here(self, _):
        connected = self._connected()
        return {"connected": connected, "cable": self._cable() if connected else None, "behind": self._has_behind() if connected else None}

    def trust(self, asked):
        """The click was the yes: this phone on the cable is the user's."""
        with self.busy:
            self._box().trust(str(asked["serial"]))
        return {}

    @staticmethod
    def _box():
        try:
            return phonebox.PhoneBox(config.load()["phonebox"])
        except config.ConfigError:
            return phonebox.PhoneBox(config.DEFAULTS["phonebox"])

    def _connected(self):
        try:
            return self._box().connected()
        except phonebox.PhoneBoxError:
            return None

    def _cable(self):
        try:
            return self._box().cable()
        except phonebox.PhoneBoxError:
            return None

    # ---- PhoneBox's own pictures behind the pages

    def _has_behind(self):
        """Whether every page has one, the titles of our pages that have their own, and a mark that is another one after every change.
        None if PhoneBox does not answer."""
        try:
            found = self._box().behind()
        except phonebox.PhoneBoxError:
            return None
        return {"all": "" in found["pictures"], "pages": [about["title"] for id, about in found["pictures"].items() if id.startswith(settings.PREFIX)],
                "mark": hashlib.sha256(json.dumps(found, sort_keys=True).encode()).hexdigest()[:16]}

    def _behind(self):
        """What the preview shows behind its pages, with the pictures themselves. Each is fetched once, for as long as it is in use."""
        kept, shown = {}, {}
        try:
            box = self._box()
            found = box.behind()
        except phonebox.PhoneBoxError:
            return {"theme": None, "pictures": {}}
        for id, about in found["pictures"].items():
            if id and not id.startswith(settings.PREFIX):
                continue
            path = about["path"]
            try:
                kept[path] = self.papers.get(path) or box.picture(path)
            except phonebox.PhoneBoxError:
                continue
            if kept[path]:
                shown[id.removeprefix(settings.PREFIX)] = {"picture": kept[path], "dim": about["dim"], "place": about["place"]}
        self.papers = kept
        return {"theme": found["theme"], "pictures": shown}

    ASKS = {"pair": pair, "paired": paired, "cancel": cancel, "answers": answers, "trust": trust, "state": state, "preview": preview, "picture": picture, "icon": save_icon, "token": save_token, "apply": apply, "shortcuts": shortcuts, "here": here, "look": look, "update": update}

    # ---- pictures

    def build_helper(self):
        """The helper reads the icons. On a Mac it has to be built the first time, so this runs beside the server."""
        try:
            self.helper = computer.build_tools(config.check({"shortcuts": {"grid": [{"name": "Any", "app": "Any"}]}}), dry_run=True)
        except (installer.InstallError, OSError) as error:
            print(f"Icons of apps cannot be shown: {error}")
        self.ready.set()

    def _helper(self):
        self.ready.wait()
        return self.helper

    def _cached(self, key, source):
        if key not in self.pictures:
            self.pictures[key] = icons.small(self._helper(), source) if self._helper() else None
        return self.pictures[key]

    def _pictures(self, chosen):
        """As icons.pictures, but every picture is read only once while the page is open."""
        helper = self.ready.is_set() and self.helper      # until it is built, apps have a drawn tile

        def one(item):
            path = Path(item["icon"]).expanduser() if item["icon"] else icons.own_file(item, config.ICONS_DIR)
            shown = {"id": item["id"], "name": item["name"]}
            icon = None
            if helper and path and path.is_file():
                icon = self._cached(f"{path} {path.stat().st_mtime}", path)
            elif helper and icons.own_icon(item):
                icon = self._cached(icons.own_icon(item), icons.own_icon(item))
            return {**shown, "icon": icon} if icon else {**shown, **icons.tile(item)}
        icons.check_glyphs(chosen)
        return icons.drawn(chosen, one)


def stamp():
    """Tells whether config.json is still the one the page has read."""
    return hashlib.sha256(config.CONFIG_FILE.read_bytes()).hexdigest() if config.CONFIG_FILE.exists() else ""


def still_this():
    """After an update this program is the older one, and would install a mixture."""
    try:
        there = updates.version_in((installer.ROOT / "src/dekko/__init__.py").read_text(encoding="utf-8"))
    except OSError:
        there = None
    if there != __version__:
        raise config.ConfigError(f"Dekko was updated while this page was open. Close it and open the settings again: {installer.ME} settings")


def looks():
    """The themes to choose from, with the colours the page paints them in."""
    own = {"background": "#000000", "foreground": "#ffffff", "accent": "#0a84ff", "red": "#ff453a", "green": "#30d158"}
    found = [{**own, "id": "dekko", "name": "Dekko"}]
    if "desktop" in computer.THEMES:
        found.append({**own, **(computer.colours() or {}), "id": "desktop", "name": "Your desktop’s"})
    return found + [{**look, "id": id} for id, look in pages.themes().items()]


def handler(board, address):
    class Handler(BaseHTTPRequestHandler):
        timeout = 30      # s without a byte, then the line closes

        def log_message(self, *_):
            pass

        def answer(self, status, content, kind="application/json", policy="default-src 'none'"):
            data = content if isinstance(content, bytes) else json.dumps(content).encode()
            self.send_response(status)
            for name, value in {"Content-Type": kind + "; charset=utf-8", "Content-Length": len(data), "Content-Security-Policy": policy, "Cache-Control": "no-store",
                                "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin"}.items():
                self.send_header(name, str(value))
            self.end_headers()
            self.wfile.write(data)

        def is_ours(self):
            """A name that some website points at 127.0.0.1 is not ours, nor is a request another site sends."""
            return self.headers.get("Host") == address and self.headers.get("Origin") in (None, f"http://{address}")

        def do_GET(self):
            path = self.path.split("?")[0]
            if not self.is_ours():
                return self.answer(403, {"error": "Not from here."})
            if path in FILES:
                name, kind = FILES[path]
                return self.answer(200, (FOLDER / name).read_bytes(), kind, PAGE_POLICY)
            page = board.previews.get(path[len("/preview/"):]) if path.startswith("/preview/") else None
            return self.answer(200, page.encode(), "text/html", PREVIEW_POLICY) if page else self.answer(404, {"error": "Not here."})

        def sent(self, most):
            """What came with the request, or None if it is too much. Also what is refused is read, up to a point, and not kept: whoever is still
            sending when the line closes never sees the answer that says why."""
            size = max(0, int(self.headers.get("Content-Length") or 0))
            if size <= most:
                return self.rfile.read(size)
            self.close_connection = True
            left = min(size, 8 * MOST_BYTES)
            while left > 0 and (part := self.rfile.read(min(left, 1 << 16))):
                left -= len(part)
            return None

        def do_POST(self):
            allowed = self.is_ours() and secrets.compare_digest((self.headers.get("X-Dekko-Key") or "").encode(), board.key.encode())
            data = self.sent(MOST_BYTES if allowed else 0)
            if not allowed:
                return self.answer(403, {"error": f"This page is from an earlier start. Run {installer.ME} settings again."})
            ask = board.ASKS.get(self.path[len("/api/"):]) if self.path.startswith("/api/") else None
            if not ask or data is None:
                return self.answer(413 if ask else 404, {"error": "This picture is too large." if ask else "Not here."})
            board.heard = time.monotonic()
            try:
                return self.answer(200, ask(board, json.loads(data or b"{}")))
            except (config.ConfigError, installer.InstallError, phonebox.PhoneBoxError) as error:
                return self.answer(400, {"error": str(error)})
            except (KeyError, TypeError, ValueError) as error:
                return self.answer(400, {"error": f"This request makes no sense: {error!r}"})
            finally:
                board.heard = time.monotonic()

    return Handler


def serve(open_page=True, say=print, port=0):
    board = Dashboard()
    server = ThreadingHTTPServer(("127.0.0.1", port), BaseHTTPRequestHandler)
    address = f"127.0.0.1:{server.server_port}"
    server.RequestHandlerClass = handler(board, address)
    server.daemon_threads = True
    threading.Thread(target=board.build_helper, daemon=True).start()
    link = f"http://{address}/#{board.key}"      # what follows the # stays in the browser and is in no request or log
    say(f"Dekko's settings: {link}")
    say("They are open as long as this runs. Close the page or press Ctrl-C to end it.")
    if open_page:
        computer.open(link)

    def watch():
        while time.monotonic() - board.heard < QUIET or board.busy.locked():
            time.sleep(2)
        server.shutdown()
    threading.Thread(target=watch, daemon=True).start()
    try:
        server.serve_forever(poll_interval=.2)
    finally:
        server.server_close()
