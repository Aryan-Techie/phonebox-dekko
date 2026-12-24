"""A stand-in for PhoneBox's local API (and for Todoist's), so no test ever talks to a real one."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit


class FakeServer:
    """`with FakeServer() as box:` serves on a free port of this Mac. Every request is kept in `box.asked`."""

    def __init__(self):
        self.asked, self.pushed = [], {}
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def handle_one(self):
                length = int(self.headers.get("Content-Length") or 0)
                body = self.rfile.read(length)
                outer.asked.append((self.command, self.path))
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

    def answer(self, method, path, query, body, headers):
        raise NotImplementedError


class FakePhoneBox(FakeServer):
    def __init__(self, settings=None, version="0.13.0"):
        super().__init__()
        self.version, self.revision, self.settings = version, 9007199254740993, settings or {}     # more than a JSON number holds
        self.state, self.phones, self.art, self.saves = {}, [], b"", 0
        self.calendar = {"events": []}
        self.on_read = None      # called after the settings were read: lets a test change them in between

    def answer(self, method, path, query, body, headers):
        ok = (200, b"", {})
        if (method, path) == ("GET", "/api/info"):
            return 200, {"version": self.version}, {}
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
        if (method, path) == ("GET", "/api/phones"):
            return 200, self.phones, {}
        if (method, path) == ("GET", "/api/state"):
            return 200, self.state, {}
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
            return ok
        if method == "POST" and path.startswith(("/api/goto/", "/api/media/")):
            return ok
        return 404, b"", {}


class FakeTodoist(FakeServer):
    def __init__(self, projects, tasks):
        super().__init__()
        self.projects, self.tasks, self.commands, self.tokens = projects, tasks, [], set()
        self.page = 200

    def answer(self, method, path, query, body, headers):
        self.tokens.add(headers.get("Authorization"))
        if (method, path) == ("GET", "/projects"):
            return 200, {"results": self.projects, "next_cursor": None}, {}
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
