"""The coming week for the Standby page, and a popup shortly before a meeting.

PhoneBox already reads the calendars added in its settings, so the events come from there. Links to calls are often only
in an event's notes, which PhoneBox leaves out; those are looked up in the calendar itself. They stay in a file on this
computer: the phone gets a number and asks for the meeting by it.
"""
import http.client
import json
import re
import threading
import time
from datetime import datetime

from . import part
from .common import STATE, fetch, number, private, swap, whole

LINKS = STATE / "meeting-links.json"
SERVICES = (("Meet", "meet.google.com"), ("Zoom", "zoom.us"), ("Teams", "teams.microsoft.com"), ("Teams", "teams.live.com"), ("Webex", "webex.com"), ("FaceTime", "facetime.apple.com"),
            ("Whereby", "whereby.com"), ("Jitsi", "meet.jit.si"))
READ_FEEDS_EVERY = 15 * 60      # s
MOST_BYTES = 20_000_000


def call_in(text, services):
    """(name of the service, link) of the first call in a text."""
    for link in re.findall(r"https://[^\s<>\"'\\]+", text or ""):
        host = link.split("/")[2].split(":")[0].lower()
        for name, known in services:
            if host == known or host.endswith("." + known):
                return name, link.rstrip(".,;)")
    return None


def calls_in_feed(text, services):
    """{title of an event: its call}, from a calendar in the iCalendar format."""
    text, found = re.sub(r"\r?\n[ \t]", "", text), {}
    for event in text.split("BEGIN:VEVENT")[1:]:
        event, end, _ = event.partition("END:VEVENT")
        if not end:
            continue
        event = event.replace("\\n", "\n").replace("\\,", ",").replace("\\;", ";")
        title, call = re.search(r"^SUMMARY[^:\n]*:(.*)$", event, re.M), call_in(event, services)
        if title and call:
            found[title[1].strip()] = call
    return found


class Meetings:
    def __init__(self, config, agent):
        self.config, self.agent = config["meetings"], agent
        self.clock = "%H:%M" if config["clock"] == "24h" else "%I:%M %p"
        self.services = [(link["name"], link["host"].lower()) for link in self.config["links"]] + list(SERVICES)
        self.feeds, self.feeds_at, self.reading, self.announced = {}, -READ_FEEDS_EVERY, None, set()      # feeds: {address: calls_in_feed}

    def _read_feeds(self):
        """Beside the rest: a calendar whose server is slow holds up nothing. Its links are there the next time."""
        if time.monotonic() - self.feeds_at < READ_FEEDS_EVERY or self.reading and self.reading.is_alive():
            return
        self.feeds_at = time.monotonic()
        self.reading = threading.Thread(target=self._fetch, daemon=True)
        self.reading.start()
        self.reading.join(1)

    def _fetch(self):
        """One that does not answer keeps the calls known from it; those of a calendar that was taken out go."""
        feeds = {}
        for calendar in (self.agent.json("settings") or {}).get("calendars") or []:
            address = str(calendar.get("url") or "").replace("webcal://", "https://")
            if not address.startswith("https://"):
                continue
            feeds[address] = self.feeds.get(address) or {}
            try:
                with fetch(address, timeout=15) as answer:
                    feeds[address] = calls_in_feed(whole(answer, 60, MOST_BYTES).decode(errors="replace"), self.services)
            except (OSError, ValueError, http.client.HTTPException):
                continue
        self.feeds = feeds

    def _group(self, calendar):
        """The user's groups from config.json. Without any, every calendar is in one."""
        groups = self.config["calendars"]
        if not groups:
            return "All calendars"
        return next((group["name"] for group in groups if (calendar or "").casefold() in (name.casefold() for name in group["include"])), None)

    def read(self):
        """What the page shows, and a popup for a meeting that is about to start."""
        found = self.agent.json("calendar")
        if not found:
            return None
        self._read_feeds()
        now, rows, links, popup = time.time() * 1000, [], {}, None
        for event in sorted(found.get("events") or [], key=lambda event: event["start"]):
            group = self._group(event.get("calendar"))
            if not group or event["end"] <= now or event["start"] > now + 7 * 86400_000:
                continue
            title = event.get("title") or "Busy"
            key = f"{title}@{event['start']}@{event.get('calendar')}"
            n = number(key)
            while str(n) in links or any(row["n"] == n for row in rows):      # two meetings never share a number
                n = n % 900000 + 1
            call = call_in(event.get("location"), self.services) or next((calls[title.strip()] for calls in self.feeds.values() if title.strip() in calls), None)
            row = {"n": n, "title": title[:120], "calendar": group, "colour": event.get("color") or "#0a84ff", "allDay": bool(event.get("allDay")),
                   "start": event["start"], "end": event["end"]}
            if call:
                row["join"], links[str(n)] = call
            rows.append(row)
            wait, before = event["start"] - now, self.config["minutesBefore"] * 60_000
            if before and not row["allDay"] and 0 < wait <= before + 10_000 and key not in self.announced:
                self.announced.add(key)
                popup = self._popup(row, event.get("location") or "", max(1, round(wait / 60_000)))
            if len(rows) == 60:
                break
        self._keep(links)
        names = [group["name"] for group in self.config["calendars"]] or ["All calendars"]
        return {"calendars": names, "events": rows}, popup

    def _popup(self, row, place, minutes):
        clock = [datetime.fromtimestamp(row[end] / 1000).strftime(self.clock).lstrip("0") for end in ("start", "end")]
        note = {"id": row["n"], "kind": "meeting", "ms": 15000, "title": row["title"], "text": f"Starts in {minutes} min",
                "details": [["Time", " to ".join(clock)], ["Calendar", row["calendar"]], ["Where", row.get("join", "") if "://" in place or not place else place]]}
        if "join" in row:
            note.update(badge="video", join=row["n"], joinLabel="Join " + row["join"])
        return note

    @staticmethod
    def _keep(links):
        LINKS.parent.mkdir(parents=True, exist_ok=True)
        new = LINKS.with_suffix(".new")
        with open(new, "w", encoding="utf-8", opener=private) as file:
            json.dump(links, file)
        swap(new, LINKS)


def join(n):
    try:
        link = json.loads(LINKS.read_text(encoding="utf-8")).get(str(n), "")
    except (OSError, ValueError):
        return False
    if not link.startswith("https://"):
        return False
    part("programs").show(link, "meeting")
    return True
