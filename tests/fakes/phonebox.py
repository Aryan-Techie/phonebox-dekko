"""A stand-in for PhoneBox's local API (and for Todoist's), so no test ever talks to a real one."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit


QR = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 3" shape-rendering="crispEdges" width="24" height="24">\n'
      '<rect x="0" y="0" width="3" height="3" fill="#ffffff"/>\n<path fill="#000000" d="M0 0h2v1h-2zM1 1h1v1h-1zM2 2h1v1h-1z"/></svg>')      # drawn as PhoneBox draws one


class FakeServer:
    """`with FakeServer() as box:` serves on a free port of this Mac. Every request is kept in `box.asked`."""

    def __init__(self):
        self.asked, self.pushed = [], {}
        self.trouble, self.open = None, 0      # "drip", "flood" or "cut", and how many of those answers are on their way
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def handle_one(self):
                length = int(self.headers.get("Content-Length") or 0)
                body = self.rfile.read(length)
                outer.asked.append((self.command, self.path))
                if outer.trouble:
                    return outer.misbehave(self)
                parts = urlsplit(self.path)
                status, answer, headers = outer.answer(self.command, parts.path, parse_qs(parts.query), body, self.headers)
                data = answer if isinstance(answer, bytes) else json.dumps(answer).encode()
                self.send_response(status)
                for name, value in {"Content-Length": str(len(data)), **headers}.items():
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(data)

            do_GET = do_POST = do_PUT = do_DELETE = handle_one

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.address = f"http://127.0.0.1:{self.server.server_port}"

    def __enter__(self):
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .02}, daemon=True).start()
        return self

    def __exit__(self, *_):
        self.server.shutdown()
        self.server.server_close()

    def misbehave(self, handler):
        """An answer that comes byte by byte, one without an end, or one that stops in the middle."""
        self.open += 1
        try:
            handler.wfile.write(b"HTTP/1.0 200 OK\r\n" + (b"Content-Length: 100\r\n\r\n[" if self.trouble == "cut" else b"\r\n"))
            while self.trouble in ("drip", "flood"):
                handler.wfile.write(b" " if self.trouble == "drip" else b" " * (1 << 20))
                time.sleep(.1 if self.trouble == "drip" else 0)
        except OSError:
            pass      # the other side had enough
        self.open -= 1

    def answer(self, method, path, query, body, headers):
        raise NotImplementedError


class FakePhoneBox(FakeServer):
    def __init__(self, settings=None, version="0.13.0"):
        super().__init__()
        self.version, self.revision, self.settings = version, 9007199254740993, settings or {}     # more than a JSON number holds
        self.state, self.phones, self.browsers, self.art, self.saves = {}, [], [], b"", 0
        self.in_network = bool((self.settings.get("lan") or {}).get("enabled"))      # as it was when "started"
        self.port_problem = None
        self.codes, self.claims, self.code_lasts = 0, 0, 300      # codes made, codes used, and s one works
        self.calendar = {"events": []}
        self.sessions = []      # AI sessions
        self.config_path = None      # where this PhoneBox says it keeps its settings
        self.on_read = None      # called after the settings were read: lets a test change them in between
        self.cable = {}      # what /api/info says of phones that hang on it and are not in use yet: "unauthorized", "untrusted", "appMissing"
        self.hooks, self.hook_problem = {"claude": False, "codex": False}, None      # whose requests come here to be shown on the phone
        self.papers, self.photos = {}, []      # pictures behind the pages: {id of a page, or "" for all of them: bytes, or None if it cannot be read now}, and those of its photo frame

    def answer(self, method, path, query, body, headers):
        ok = (200, b"", {})
        if (method, path) == ("GET", "/api/info"):
            return 200, {"version": self.version, **({"configPath": self.config_path} if self.config_path else {}), **self.cable}, {}
        if (method, path) == ("GET", "/api/settings"):
            answer = 200, json.loads(json.dumps(self.settings)), {"X-Config-Version": str(self.revision)}
            if self.on_read:
                self.on_read()
            return answer
        if (method, path) == ("PUT", "/api/settings"):
            if not (headers.get("Content-Type") or "").startswith("application/json"):
                return 415, b"", {}
            if headers.get("X-Config-Version") != str(self.revision):
                return 409, {"error": "changed"}, {}
            self.settings, self.revision, self.saves = json.loads(body), self.revision + 1, self.saves + 1
            return ok
        if (method, path) == ("GET", "/api/config"):      # what a phone gets, as far as anybody here asks for it
            rev = lambda id: str(len(self.papers[id] or b"")) if id in self.papers else None
            pages = [{**page, "pictureRev": rev(page["id"]) if (page.get("photoBg") or {}).get("source") == "image" else None} for page in self.settings.get("pages") or []]
            return 200, {"version": str(self.revision), "config": {"display": self.settings.get("display") or {}, "wallpaperRev": rev(""), "pages": pages}}, {}
        if (method, path) == ("GET", "/api/wallpaper"):
            page = query.get("page", [""])[0]
            return (200, self.papers[page], {"Content-Type": "image/png"}) if self.papers.get(page) else (503 if page in self.papers else 404, b"", {})
        if (method, path) == ("GET", "/api/photos"):
            return 200, {"ids": [str(i) for i in range(len(self.photos))], "error": None, "scanning": False}, {}
        if method == "GET" and path.startswith("/api/photos/"):
            return 200, self.photos[int(path.rsplit("/", 1)[1])], {"Content-Type": "image/jpeg"}
        if (method, path) == ("GET", "/api/phones"):
            return 200, self.phones, {}
        if (method, path) == ("GET", "/api/browsers"):
            return 200, {"claims": self.claims, "browsers": self.browsers}, {}
        lan = self.settings.get("lan") or {}
        if (method, path) == ("GET", "/api/lan"):
            on = bool(lan.get("enabled"))
            return 200, {"configured": on, "active": self.in_network, "port": 8766, "restartNeeded": on != self.in_network, "portProblem": self.port_problem if on else None}, {}
        if (method, path) == ("POST", "/api/restart"):
            self.in_network = bool(lan.get("enabled"))
            return ok
        if (method, path) == ("POST", "/api/browsers/start"):
            if not self.in_network or not lan.get("browserPanel"):
                return 200, {"enabled": False, "wifi": self.in_network, "panel": bool(lan.get("browserPanel"))}, {}
            self.codes += 1
            return 200, {"enabled": True, "code": "ABCD-EFGH", "expiresAt": (time.time() + self.code_lasts) * 1000, "attempt": 7, "claims": self.claims,
                         "urls": ["https://192.0.2.4:8766/panel/", "https://172.18.0.1:8766/panel/", "https://192.0.2.5:8766/panel/"], "check": "E7B7 60CC", "qr": QR}, {}
        if (method, path) == ("POST", "/api/browsers/cancel"):
            return ok
        if (method, path) == ("POST", "/api/settings/usb-trust"):
            serial, waits = query.get("serial", [""])[0], self.cable.get("untrusted") or []
            if headers.get("X-Config-Version") != str(self.revision):
                return 409, {"error": "changed"}, {}
            if serial not in [phone["serial"] for phone in waits]:
                return 404, {"error": "not-pending"}, {}
            self.cable["untrusted"] = [phone for phone in waits if phone["serial"] != serial]
            self.settings["trustedUsbSerials"], self.revision = [*(self.settings.get("trustedUsbSerials") or []), serial], self.revision + 1
            return ok
        if path in ("/api/claude/hook", "/api/codex/hook"):
            agent = path.split("/")[2]
            if method == "GET":
                return 200, {"installed": self.hooks[agent], "path": f"~/.{agent}/a file of its own"}, {}
            if self.hook_problem:
                return 400, {"error": self.hook_problem}, {}
            self.hooks[agent] = method == "POST"
            return ok
        if (method, path) == ("GET", "/api/state"):
            return 200, self.state, {}
        if path == "/api/work":
            return 200, {"sessions": self.sessions}, {}
        if (method, path) == ("GET", "/api/calendar"):
            return 200, self.calendar, {}
        if (method, path) == ("GET", "/api/art"):
            return (200, self.art, {}) if self.art else (404, b"", {})
        if (method, path) == ("GET", "/api/push"):
            return 200, {"version": 1, "items": self.pushed}, {}
        if path.startswith("/api/push/"):
            key = path.rsplit("/", 1)[1]
            if method == "POST":
                if len(body) > 64 * 1024:
                    return 413, b"", {}
                self.pushed[key] = {"data": json.loads(body), "at": time.time() * 1000}
            elif method == "DELETE":
                self.pushed.pop(key, None)
            elif method == "GET":
                return (200, self.pushed[key], {}) if key in self.pushed else (404, b"", {})
            return ok
        if method == "POST" and path.startswith(("/api/goto/", "/api/media/")):
            return ok
        return 404, b"", {}


class FakeTodoist(FakeServer):
    def __init__(self, projects, tasks):
        super().__init__()
        self.projects, self.tasks, self.commands, self.tokens = projects, tasks, [], set()
        self.sections = []
        self.page = 200

    def answer(self, method, path, query, body, headers):
        self.tokens.add(headers.get("Authorization"))
        if (method, path) == ("GET", "/projects"):
            return 200, {"results": self.projects, "next_cursor": None}, {}
        if (method, path) == ("GET", "/sections"):
            return self._page([section for section in self.sections if section["project_id"] == query["project_id"][0]], query)
        if (method, path) == ("GET", "/tasks/filter"):
            return self._page([task for task in self.tasks if task.get("today")], query)
        if (method, path) == ("GET", "/tasks"):
            return self._page([task for task in self.tasks if task["project_id"] == query["project_id"][0]], query)
        if method == "GET" and path.startswith("/tasks/"):
            return 200, next(task for task in self.tasks if task["id"] == path[7:]), {}
        if method == "POST" and path.endswith("/close"):
            self.tasks = [task for task in self.tasks if task["id"] != path.split("/")[2]]
            return 204, b"", {}
        if (method, path) == ("POST", "/sync"):
            command = json.loads(parse_qs(body.decode())["commands"][0])[0]
            self.commands.append(command)
            next(task for task in self.tasks if task["id"] == command["args"]["id"]).update(command["args"])
            return 200, {"sync_status": {command["uuid"]: "ok"}}, {}
        return 404, b"", {}

    def _page(self, found, query):
        start = int(query.get("cursor", ["0"])[0])
        more = start + self.page < len(found)
        return 200, {"results": found[start:start + self.page], "next_cursor": str(start + self.page) if more else None}, {}
