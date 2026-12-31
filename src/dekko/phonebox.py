"""PhoneBox's settings and push API, as far as Dekko needs them. Only this computer is ever asked: config.py refuses any
other address."""
import base64
import http.client
import json
import time
import urllib.error
import urllib.request
from urllib.parse import quote

from .tasks import is_ours, whole

TESTED = ("0.13",)     # PhoneBox versions this release was tried with
ASKING = {"claude": "Claude Code", "codex": "Codex"}      # agents that PhoneBox lets ask on the phone, each through a hook in the agent's own settings
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # a proxy for the internet must never see this


class PhoneBoxError(Exception):
    """PhoneBox did not do what was asked. The text is for the user."""


class Conflict(PhoneBoxError):
    """The settings changed between reading and saving."""


class PhoneBox:
    def __init__(self, address):
        self.address = address.rstrip("/")

    def _ask(self, path, method="GET", body=None, headers=None):
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        request = urllib.request.Request(f"{self.address}/api/{path}", data=data, method=method, headers=headers or {})
        if data is not None:
            request.add_header("Content-Type", "application/json; charset=utf-8")
        try:
            return DIRECT.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            if error.code == 409:
                raise Conflict("PhoneBox's settings changed while Dekko was reading them. Nothing was saved. Run the command again.") from None
            raise PhoneBoxError(f"PhoneBox refused ({error.code}): {_reason(error)}") from None
        except (urllib.error.URLError, OSError):
            raise PhoneBoxError(f"PhoneBox does not answer at {self.address}. Is it running?") from None

    def _json(self, path):
        with self._ask(path) as answer:
            return json.loads(self._read(answer))

    def _read(self, answer):
        try:
            return whole(answer, 20)
        except (OSError, http.client.HTTPException):
            raise PhoneBoxError(f"PhoneBox at {self.address} began to answer and did not finish. Start it anew, then try again.") from None

    def version(self):
        return str(self._json("info").get("version") or "unknown")

    def phones(self):
        return self._json("phones")

    def pairings(self):
        """The browsers paired with PhoneBox's browser panel, which is how an iPhone shows Dekko, and how often a code was used."""
        return {"claims": 0, "browsers": [], **self._json("browsers")}

    def connected(self):
        """What shows PhoneBox now: {"phone": number, "browser": number}. A phone has PhoneBox's app."""
        def here(devices):
            return sum(time.time() * 1000 - (device.get("lastSeen") or 0) < 20000 for device in devices)
        return {"phone": here(self.phones()), "browser": here(self.pairings()["browsers"])}

    def cable(self):
        """What phones on the cable wait for before PhoneBox uses them: that the phone allows it, that somebody here trusts it, or the app."""
        about = self._json("info")
        return {"allow": bool(about.get("unauthorized")), "app": bool(about.get("appMissing")),
                "trust": [{"serial": phone["serial"], "name": phone.get("name") or phone.get("model")} for phone in about.get("untrusted") or []]}

    def trust(self, serial):
        """Says that a phone on the cable is the user's. Until then PhoneBox leaves it alone, so only a click here may do that."""
        if serial not in [phone["serial"] for phone in self.cable()["trust"]]:
            raise PhoneBoxError("This phone is not on the cable any more. Plug it in again.")
        _, version = self.settings()
        self._ask("settings/usb-trust?serial=" + quote(serial, safe=""), "POST", {}, {"X-Config-Version": version}).close()

    def behind(self):
        """What PhoneBox has behind its pages: {"theme": its theme, "pictures": {id of a page, or "" for all of them: {"path", "dim" in per cent, "place",
        and "title" of the page}}}. `picture` gets one of them."""
        about, pictures, photos = self._json("config")["config"], {}, None
        display = about.get("display") or {}
        number = lambda of, key, usual: of[key] if isinstance(of.get(key), (int, float)) else usual
        spot = lambda of: f"{number(of, 'cropX', 50)}% {number(of, 'cropY', 50)}%"
        if about.get("wallpaperRev"):
            chosen = display.get("wallpaper") or {}
            dim = number(chosen, "dim", 45)
            pictures[""] = {"path": f"wallpaper?v={quote(str(about['wallpaperRev']))}", "dim": max(60, dim) if display.get("theme") == "white" else dim, "place": spot(chosen)}
        for page in about.get("pages") or []:
            chosen = page.get("photoBg") or {}
            if not chosen.get("enabled") or page.get("enabled") is False:
                continue
            if chosen.get("source") == "image":
                path, place = page.get("pictureRev") and f"wallpaper?page={quote(page['id'])}&v={quote(str(page['pictureRev']))}", spot(chosen)
            else:      # one after the other, from the folder of its photo frame
                photos = self._json("photos").get("ids") or [] if photos is None else photos
                path, place = photos and f"photos/{quote(str(photos[0]))}", {"top": "50% 0%", "bottom": "50% 100%"}.get(chosen.get("position"), "50% 50%")
            if path:
                pictures[page["id"]] = {"path": path, "dim": number(chosen, "dim", 45), "place": place, "title": page.get("title")}
        return {"theme": display.get("theme"), "pictures": pictures}

    def picture(self, path):
        """A picture of PhoneBox's as an address that has it in itself, or None if it is none."""
        with self._ask(path) as answer:
            kind = answer.headers.get("Content-Type") or ""
            data = self._read(answer)
        return f"data:{kind};base64,{base64.b64encode(data).decode()}" if kind in ("image/jpeg", "image/png", "image/webp") else None

    def lan(self):
        """Whether PhoneBox answers in the network, and whether it has to start again for that."""
        return self._json("lan")

    def new_code(self):
        """The address, a one-time code and a QR code for a browser, or {"enabled": False} while the browser panel is off."""
        with self._ask("browsers/start", "POST", {}) as answer:
            return json.loads(self._read(answer))

    def cancel_code(self, attempt):
        self._ask(f"browsers/cancel?attempt={int(attempt)}", "POST", {}).close()

    def answers(self):
        """Whose requests come to the phone, with Allow and Deny: {"claude": yes or no, "codex": yes or no}. PhoneBox has a hook for each and one switch for both."""
        on = (self._json("settings").get("claude") or {}).get("phoneApprovals") is not False
        return {agent: on and self._hooked(agent) for agent in ASKING}

    def _hooked(self, agent):
        return self._json(agent + "/hook").get("installed") is True

    def answer_for(self, agent, on):
        """Puts the hook of one agent in, or takes it out. PhoneBox writes it, and keeps a copy of the file from before. Returns whether it is a new one."""
        found, version = self.settings()
        new = on and not self._hooked(agent)
        self._ask(agent + "/hook", "POST" if on else "DELETE", {}).close()
        if on and (found.get("claude") or {}).get("phoneApprovals") is False:
            self.save({**found, "claude": {**found["claude"], "phoneApprovals": True}}, version)
        return new

    def restart(self):
        self._ask("restart", "POST", {}).close()

    def settings(self):
        """(the settings, their version). The version goes back with `save`, so a change by someone else is noticed."""
        if not is_ours(self._json("info")):
            raise PhoneBoxError("The PhoneBox that answers here belongs to somebody else who is signed in on this computer. Nothing was changed. Quit it there, then start yours.")
        with self._ask("settings") as answer:
            version = answer.headers.get("X-Config-Version")
            if not version:
                raise PhoneBoxError("PhoneBox sent its settings without a version, so they cannot be changed safely.")
            return json.loads(self._read(answer)), version

    def save(self, settings, version):
        self._ask("settings", "PUT", settings, {"X-Config-Version": version}).close()

    def push(self, key, value):
        self._ask("push/" + key, "POST", value).close()

    def forget(self, prefix):
        """Takes back every pushed value whose key starts with `prefix`, or with one of several."""
        for key in self._json("push").get("items") or {}:
            if key.startswith(prefix):
                self._ask("push/" + key, "DELETE").close()


def is_tested(version):
    return any(version == known or version.startswith(known + ".") for known in TESTED)


def _reason(error):
    try:
        return json.load(error).get("error") or "no reason given"
    except (ValueError, AttributeError):
        return "no reason given"
