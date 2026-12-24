#!/usr/bin/env python3
"""Keeps the Tasks page in step with Todoist, and does what a tap on it asks for.

  watch       every 30 s, or every 2 min while nobody is at the computer; the phone hears only about changes
  sync        once, now
  done N      open N      complete a task, or show it in Todoist
  today N     tomorrow N  weekend N  next-week N  no-date N     move it; its time and repeat rule stay
  p1 N        ... p4 N    set its priority

The phone knows tasks by a number. Which Todoist task that is stays in a file on this computer, and so does the token.
The installer copies this one file into place, so it uses nothing but Python itself.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HOME = Path(os.environ.get("DEKKO_HOME") or "~/.local/share/dekko").expanduser()
TOKEN_FILE = Path("~/.config/dekko/todoist-token").expanduser()
IDS_FILE = HOME / "state" / "task-ids.json"
API = os.environ.get("DEKKO_TODOIST") or "https://api.todoist.com/api/v1"     # the tests bring their own

SHOWN = 60               # rows per list; the page counts the rest
KEPT_IDS = 2000
FAST, SLOW, IDLE = 30, 120, 120     # seconds
MOST_BYTES = 60_000      # PhoneBox takes 64 KB per value
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # PhoneBox is on this computer: never through a proxy
COLOURS = {
    "berry_red": "#b8256f", "red": "#db4035", "orange": "#ff9933", "yellow": "#fad000", "olive_green": "#afb83b",
    "lime_green": "#7ecc49", "green": "#299438", "mint_green": "#6accbc", "teal": "#158fad", "sky_blue": "#14aaf5",
    "light_blue": "#96c3eb", "blue": "#4073ff", "grape": "#884dff", "violet": "#af38eb", "lavender": "#eb96eb",
    "magenta": "#e05194", "salmon": "#ff8d85", "charcoal": "#808080", "grey": "#b8b8b8", "taupe": "#ccac93",
}


def log(text):
    print(time.strftime("%Y-%m-%dT%H:%M:%S"), text, file=sys.stderr, flush=True)


# ---- Todoist

def ask(path, params=None, form=None, method=None):
    address = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    data = urllib.parse.urlencode(form).encode() if form is not None else None
    request = urllib.request.Request(address, data=data, method=method, headers={"Authorization": "Bearer " + TOKEN_FILE.read_text().strip()})
    with urllib.request.urlopen(request, timeout=15) as answer:
        body = answer.read()
    return json.loads(body) if body else None


def ask_all(path, params=None):
    """Every page of a list."""
    found, cursor = [], None
    while True:
        page = ask(path, {**(params or {}), "limit": 200, **({"cursor": cursor} if cursor else {})})
        found += page.get("results") or []
        cursor = page.get("next_cursor")
        if not cursor:
            return found


def number(text):
    """A small number that always stands for the same text (the helpers for Mac and Linux have the same function)."""
    value = 5381
    for byte in text.encode():
        value = (value * 33 & 0xFFFFFFFF) ^ byte
    return value % 900000 + 1


def row(task, projects, n):
    due, project = task.get("due") or {}, projects.get(task.get("project_id")) or {}
    is_inbox = bool(project.get("inbox_project") or project.get("is_inbox_project"))
    return {
        "n": n,
        "text": task.get("content", "")[:300],
        "note": (task.get("description") or "").strip().split("\n")[0][:140],
        "priority": 5 - task.get("priority", 1),      # Todoist's own apps call the highest 1, its API calls it 4
        "due": due.get("date"),
        "again": (due.get("string") or "repeats") if due.get("is_recurring") else "",
        "project": "" if is_inbox else project.get("name", ""),
        "colour": COLOURS.get(project.get("color"), "#808080"),
        "labels": task.get("labels") or [],
        "child": bool(task.get("parent_id")),
    }


def lists():
    """What the page shows."""
    projects = {project["id"]: project for project in ask_all("/projects")}
    inbox = next((key for key, project in projects.items() if project.get("inbox_project") or project.get("is_inbox_project")), None)
    today = ask_all("/tasks/filter", {"query": "today | overdue"})
    waiting = ask_all("/tasks", {"project_id": inbox}) if inbox else []
    today.sort(key=lambda task: ((task.get("due") or {}).get("date") or "", -task.get("priority", 1), task.get("day_order") or 0))
    waiting.sort(key=lambda task: task.get("child_order") or 0)
    numbers = remember([task["id"] for task in today[:SHOWN] + waiting[:SHOWN]])
    rows = {"today": [row(task, projects, numbers[task["id"]]) for task in today[:SHOWN]],
            "inbox": [row(task, projects, numbers[task["id"]]) for task in waiting[:SHOWN]]}
    while len(packed(rows)) > MOST_BYTES:      # long texts: the longer list gives way
        max(rows.values(), key=len).pop()
    shown = dict(rows)
    for name, everything, some in (("moreToday", today, rows["today"]), ("moreInbox", waiting, rows["inbox"])):
        if len(everything) > len(some):
            shown[name] = len(everything) - len(some)
    return shown


def packed(value):
    return json.dumps(value, ensure_ascii=False).encode()


# ---- number -> task, on this computer only

def known_ids():
    try:
        return json.loads(IDS_FILE.read_text())
    except (OSError, ValueError):
        return {}


def remember(ids):
    """Gives every task a number of its own and keeps the list. A task keeps the number it has."""
    known = known_ids()
    numbers, merged = {task: int(n) for n, task in known.items()}, dict(known)
    for task in ids:
        if task not in numbers:
            n = number(task)
            while str(n) in merged:      # taken by another task: a tap must never reach the wrong one
                n = n % 900000 + 1
            numbers[task] = n
        merged.pop(str(numbers[task]), None)
        merged[str(numbers[task])] = task      # the newest go last
    if merged.keys() != known.keys():
        write_private(IDS_FILE, json.dumps(dict(list(merged.items())[-KEPT_IDS:])))
    return {task: numbers[task] for task in ids}


def write_private(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(f"{path.name}.{os.getpid()}")
    with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
        file.write(text)
    part.replace(path)


# ---- changes

def target_day(what, today=None):
    """Weekend and next week are the coming Saturday and Monday, never today."""
    today = today or date.today()
    return today + timedelta(days={
        "today": 0,
        "tomorrow": 1,
        "weekend": (5 - today.weekday()) % 7 or 7,
        "next-week": 7 - today.weekday(),
    }[what])


def due_on(due, day):
    """A task's due value moved to another day. Its time, time zone and repeat rule stay."""
    due = due or {}
    old = due.get("date") or ""
    if len(old) <= 10:
        new = day.isoformat()
    elif old.endswith("Z"):      # a time in a fixed zone is stored in UTC: move it as a local time
        from zoneinfo import ZoneInfo
        zone = ZoneInfo(due["timezone"]) if due.get("timezone") else None
        moment = datetime.fromisoformat(old.replace("Z", "+00:00")).astimezone(zone)
        moment = moment.replace(year=day.year, month=day.month, day=day.day)
        new = moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    else:
        new = day.isoformat() + old[10:]
    moved = {"date": new}
    if due.get("timezone"):
        moved["timezone"] = due["timezone"]
    if due.get("is_recurring"):
        moved.update(string=due.get("string"), lang=due.get("lang") or "en", is_recurring=True)
    return moved


def change(task, what):
    if re.fullmatch("p[1-4]", what):
        values = {"priority": 5 - int(what[1])}
    elif what == "no-date":
        values = {"due": None}
    else:
        values = {"due": due_on(ask(f"/tasks/{task}").get("due"), target_day(what))}
    command = str(uuid.uuid4())
    answer = ask("/sync", form={"commands": json.dumps([{"type": "item_update", "uuid": command, "args": {"id": task, **values}}])})
    status = (answer.get("sync_status") or {}).get(command)
    if status != "ok":
        raise RuntimeError(f"Todoist refused the change: {status}")


def act(what, n):
    task = known_ids().get(str(n))
    if not task:
        return log(f"{what}: no task {n}")
    if what == "open":
        mac = sys.platform == "darwin"
        return subprocess.run(["/usr/bin/open", "https://app.todoist.com/app/task/" + task] if mac else [str(HOME / "bin/dekko-linux"), "task", task], check=False)
    try:
        if what == "done":
            ask(f"/tasks/{task}/close", method="POST")
        else:
            change(task, what)
    finally:
        push(lists())      # also after a failure, so the phone shows what is true


# ---- the phone

def push(value):
    address = json.loads((HOME / "config.json").read_text())["phonebox"]
    request = urllib.request.Request(address + "/api/push/dekko-tasks", data=packed(value), headers={"Content-Type": "application/json"})
    DIRECT.open(request, timeout=5).close()


def idle_seconds():
    """How long nobody has touched the computer. 0 where that cannot be known."""
    try:
        if sys.platform != "darwin":
            return 0 if "yes" not in subprocess.run(["loginctl", "show-user", str(os.getuid()), "-p", "IdleHint"], capture_output=True, text=True, timeout=5).stdout else SLOW
        text = subprocess.run(["/usr/sbin/ioreg", "-c", "IOHIDSystem", "-d", "4"], capture_output=True, text=True, timeout=5).stdout
        return int(re.search(r'"HIDIdleTime" = (\d+)', text).group(1)) / 1e9
    except (OSError, AttributeError, subprocess.TimeoutExpired):
        return 0


def watch():
    sent, sent_at, next_at, trouble = None, 0, 0, None
    while True:
        now = time.time()
        if now >= next_at:      # by the clock, so it runs at once when the computer wakes up
            try:
                value = lists()
                if value != sent or now - sent_at > 300:      # again every 5 min, in case one got lost
                    push(value)
                    sent, sent_at = value, now
                if trouble:
                    log("working again")
                trouble = None
            except Exception as error:      # noqa: BLE001: whatever it is, the next round tries again
                text = "the token was refused. Run ./dekko token" if getattr(error, "code", 0) in (401, 403) else repr(error)[:200]
                if text != trouble:
                    log(text)
                trouble = text
            next_at = time.time() + (FAST if idle_seconds() < IDLE else SLOW)
        time.sleep(5)


def main(words):
    if words == ["watch"]:
        watch()
    elif words == ["sync"]:
        push(lists())
    elif len(words) == 2 and words[1].isdigit() and re.fullmatch("done|open|today|tomorrow|weekend|next-week|no-date|p[1-4]", words[0]):
        act(words[0], int(words[1]))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
