"""What apps on this computer say in a notification, as the phone may have it: from which apps, and how much of it. Off
until somebody turns it on. Nothing of it is written down here."""
import html
import re
import time
import zlib

from . import part

SAME = 5          # seconds in which the same words are the same notification: GNOME hands one on, and it is heard twice
CHANGED = 10      # seconds in which an app that changes what it said only tells how far it has come
MOST = {"app": 60, "title": 160, "text": 600}


def plain(text, most):
    """Without the few tags a notification may have. `<3` is not one of them."""
    text = html.unescape(re.sub(r"</?(?:b|i|u|a|p|br|img|span|font|tt|big|small)\b[^<>]*>", " ", text or "", flags=re.IGNORECASE))
    text = " ".join(text.split())
    return text if len(text) <= most else text[:most - 1].rstrip() + "…"


def number(app):
    """What the phone calls an app: a number made of its id. So nothing has to be written down to know it again."""
    return zlib.crc32(app.id.encode()) or 1


class Notices:
    def __init__(self, chosen):
        self.chosen, self.said = chosen, {}      # (app, title, text), or an app that changes its own -> when
        self.apps = {}      # what was looked for, by an id or a name -> the app on this computer, or None

    def _app(self, name):
        if name not in self.apps:
            self.apps[name] = part("apps").by_name(name) if name else None
        return self.apps[name]

    def _may_open(self, app):
        """Whether a tap on the phone may open it: it may hear from it, and it is an app somebody would open."""
        return self.is_wanted(*app.names) and app.is_shown()

    def by_number(self, wanted):
        """The app the phone means."""
        if not self.chosen["enabled"]:
            return None
        return next((app for app in part("apps").known() if number(app) == wanted and self._may_open(app)), None)

    def is_wanted(self, *names):
        return self.chosen["from"] == "every" or any(wanted.lower() in name.lower() for wanted in self.chosen["apps"] for name in names)

    def note(self, app, title, text, changes=False, id=""):
        """The popup for a notification, or None if the phone is not to have it. What the user does not want to see there does
        not go there, so it is not in it. `changes`: it takes the place of an earlier one. `id`: which app it says it is from."""
        said, title, text = (plain(value, MOST[kind]) for value, kind in ((app, "app"), (title, "title"), (text, "text")))
        there = self._app(id)
        sender = there or self._app(said)
        names = sender.names if sender else []
        app = names[0] if there and said.casefold() not in map(str.casefold, names) else said      # GTK leaves the name out, and KDE says its own for an app in a sandbox
        if not self.is_wanted(said, *names) or not (app or (title and self.chosen["show"] != "app")):
            return None
        now = time.monotonic()
        self.said = {what: at for what, at in self.said.items() if now - at < CHANGED}
        what, last = (app, title, text), self.said.get(app)
        is_old = now - self.said.get(what, -1e9) < SAME or (changes and last is not None)
        self.said[what] = self.said[app] = now
        if is_old:
            return None
        note = {"id": time.time_ns() // 1_000_000, "kind": "app", "app": app or title}
        if self.chosen["show"] != "app":
            note.update(title=title, body=text, open=self.chosen["show"] == "all")
        if sender and self._may_open(sender):
            note["appId"] = number(sender)
        return note
