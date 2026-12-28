"""What apps on this computer say in a notification, as the phone may have it: from which apps, and how much of it. Off
until somebody turns it on. Nothing of it is written down here."""
import html
import re
import time

SAME = 5          # seconds in which the same words are the same notification: GNOME hands one on, and it is heard twice
CHANGED = 10      # seconds in which an app that changes what it said only tells how far it has come
MOST = {"app": 60, "title": 160, "text": 600}


def plain(text, most):
    """Without the few tags a notification may have. `<3` is not one of them."""
    text = html.unescape(re.sub(r"</?(?:b|i|u|a|p|br|img|span|font|tt|big|small)\b[^<>]*>", " ", text or "", flags=re.IGNORECASE))
    text = " ".join(text.split())
    return text if len(text) <= most else text[:most - 1].rstrip() + "…"


class Notices:
    def __init__(self, chosen):
        self.chosen, self.said = chosen, {}      # (app, title, text), or an app that changes its own -> when

    def is_wanted(self, app):
        return self.chosen["from"] == "every" or any(name.lower() in app.lower() for name in self.chosen["apps"])

    def note(self, app, title, text, changes=False):
        """The popup for a notification, or None if the phone is not to have it. What the user does not want to see there does
        not go there, so it is not in it. `changes`: it takes the place of an earlier one."""
        app, title, text = (plain(value, MOST[kind]) for value, kind in ((app, "app"), (title, "title"), (text, "text")))
        if not self.is_wanted(app) or not (app or (title and self.chosen["show"] != "app")):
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
        return note
