#!/usr/bin/env python3
"""Keeps the Tasks page in step with Todoist or with your own notes, and does what a tap on it asks for. If the tasks are in
Apple's Reminders, Dekko Reminders (mac/reminders) does both, and this only hands the taps to it.

  watch       Todoist every 30 s, or every 2 min while nobody is at the computer. Notes every 5 s. The phone hears only about changes.
              While no phone is connected nothing is read and Todoist is not asked
  sync        once, now
  done N      open N      complete a task, or show it where it is from
  today N     tomorrow N  weekend N  next-week N  no-date N     move it; its time and repeat rule stay
  p1 N        ... p4 N    set its priority
  project N   the second list shows this project of Todoist's, 0 for the inbox
  split N     Today gets N percent of the page. PhoneBox keeps that, as it keeps the lists

The phone knows tasks and projects by a number. Which one that is stays on this computer, and so does the token.
The installer copies this file and notes.py into place, so they use nothing but Python itself.
"""
import http.client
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

if __package__:
    from . import notes
else:
    import notes

WINDOWS = sys.platform == "win32"
if WINDOWS:
    import msvcrt
    HOME, TOKEN_FILE = Path(os.environ.get("DEKKO_HOME") or Path(os.environ["LOCALAPPDATA"], "Dekko", "data")), Path(os.environ["APPDATA"], "Dekko", "todoist-token")
else:
    import fcntl
    HOME, TOKEN_FILE = Path(os.environ.get("DEKKO_HOME") or "~/.local/share/dekko").expanduser(), Path("~/.config/dekko/todoist-token").expanduser()
IDS_FILE = HOME / "state" / "task-ids.json"
PROJECT_FILE = HOME / "state" / "task-project"      # Todoist's id of the project in the second list. None, or an empty one: the inbox
API = os.environ.get("DEKKO_TODOIST") or "https://api.todoist.com/api/v1"     # the tests bring their own

SHOWN = 60               # rows per list; the page counts the rest
MOST_PROJECTS = 150      # to choose from
KEPT_IDS = 2000
FAST, SLOW, IDLE = 30, 120, 120     # seconds
MOST_BYTES = 60_000      # PhoneBox takes 64 KB per value
NOTES_EVERY = 5          # seconds, or a hundred times as long as reading them takes
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # PhoneBox is on this computer: never through a proxy
COLOURS = {
    "berry_red": "#b8256f", "red": "#db4035", "orange": "#ff9933", "yellow": "#fad000", "olive_green": "#afb83b",
    "lime_green": "#7ecc49", "green": "#299438", "mint_green": "#6accbc", "teal": "#158fad", "sky_blue": "#14aaf5",
    "light_blue": "#96c3eb", "blue": "#4073ff", "grape": "#884dff", "violet": "#af38eb", "lavender": "#eb96eb",
    "magenta": "#e05194", "salmon": "#ff8d85", "charcoal": "#808080", "grey": "#b8b8b8", "taupe": "#ccac93",
}


def log(text):
    print(time.strftime("%Y-%m-%dT%H:%M:%S"), text, file=sys.stderr, flush=True)


def whole(answer, seconds, most=32_000_000):
    """All of an answer. A timeout alone starts anew with every byte, so one that drips would hold this up for ever, and one
    without an end would fill the memory. (The helper for Linux and Windows has the same function.)"""
    parts, size, end = [], 0, time.monotonic() + seconds
    while part := answer.read1(1 << 16):
        parts.append(part)
        size += len(part)
        if size > most or time.monotonic() > end:
            raise OSError("this answer has no end")
    if getattr(answer, "length", None):
        raise OSError("this answer was cut off")
    return b"".join(parts)


# ---- Todoist

def ask(path, params=None, form=None, method=None):
    address = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    data = urllib.parse.urlencode(form).encode() if form is not None else None
    request = urllib.request.Request(address, data=data, method=method)
    request.add_unredirected_header("Authorization", "Bearer " + TOKEN_FILE.read_text().strip())      # for Todoist only, never for where it may point to
    if WINDOWS:
        from dekko_helper.windows.trust import fetch
    else:
        fetch = urllib.request.urlopen
    with fetch(request, timeout=15) as answer:
        body = whole(answer, 30)
    return json.loads(body) if body else None


def ask_all(path, params=None):
    """Every page of a list."""
    found, cursor = [], None
    for _ in range(50):      # 10,000 tasks
        page = ask(path, {**(params or {}), "limit": 200, **({"cursor": cursor} if cursor else {})})
        found += page.get("results") or []
        cursor = page.get("next_cursor")
        if not cursor:
            break
    return found


def number(text):
    """A small number that always stands for the same text (the helpers for Mac and Linux have the same function)."""
    value = 5381
    for byte in text.encode():
        value = (value * 33 & 0xFFFFFFFF) ^ byte
    return value % 900000 + 1


def is_inbox(project):
    return bool(project.get("inbox_project") or project.get("is_inbox_project"))


def colour(thing):
    return COLOURS.get(thing.get("color"), "#808080")


def row(task, projects):
    due, project = task.get("due") or {}, projects.get(task.get("project_id")) or {}
    return {
        "text": task.get("content", "")[:300],
        "note": (task.get("description") or "").strip().split("\n")[0][:140],
        "priority": 5 - task.get("priority", 1),      # Todoist's own apps call the highest 1, its API calls it 4
        "due": due.get("date"),
        "again": (due.get("string") or "repeats") if due.get("is_recurring") else "",
        "project": "" if is_inbox(project) else project.get("name", ""),
        "colour": colour(project),
        "labels": task.get("labels") or [],
        "child": bool(task.get("parent_id")),
    }


def from_todoist():
    """(today, the second list, what else the page has to know: the projects, and which one the second list shows)"""
    while True:      # somebody chose another project meanwhile: once more, or its name would stand above the wrong tasks
        wanted = chosen_project()
        found = read_todoist(wanted)
        if chosen_project() == wanted:
            return found


def read_todoist(wanted):
    projects = {project["id"]: project for project in ask_all("/projects")}
    inbox = next((key for key, project in projects.items() if is_inbox(project)), None)
    shown = wanted if wanted in projects and wanted != inbox else None      # one that is gone, or put away: the inbox again
    place = shown or inbox
    today = ask_all("/tasks/filter", {"query": "today | overdue"})
    waiting = ask_all("/tasks", {"project_id": place}) if place else []
    today.sort(key=lambda task: ((task.get("due") or {}).get("date") or "", -task.get("priority", 1), task.get("day_order") or 0))
    names = in_order(waiting, place)
    numbers = project_numbers(projects)
    more = {"projects": to_choose(projects, numbers)}
    if shown:
        more["project"] = {"n": numbers[shown], "name": projects[shown]["name"][:80], "colour": colour(projects[shown])}
    second = [(task["id"], {**row(task, projects), **({"section": names[task["section_id"]]} if task.get("section_id") in names else {})}) for task in waiting]
    return [(task["id"], row(task, projects)) for task in today], second, more


def in_order(tasks, project):
    """Sorts the tasks of a project as Todoist shows them: first those without a section, each task followed by its own.
    Gives the names of the sections."""
    sections = {section["id"]: section for section in ask_all("/sections", {"project_id": project})} if any(task.get("section_id") for task in tasks) else {}
    known = {task["id"]: task for task in tasks}

    def place(task, deep=0):
        above = known.get(task.get("parent_id")) if deep < 10 else None
        section = sections.get(task.get("section_id"))
        return (place(above, deep + 1) if above else [(section.get("section_order") or 0) if section else -1]) + [task.get("child_order") or 0]
    tasks.sort(key=place)
    return {key: section["name"][:80] for key, section in sections.items()}


def project_numbers(projects):
    """A number for each that no other one has: a tap must never reach the wrong project."""
    numbers = {}
    for project in sorted(projects):
        n = number(project)
        while n in numbers.values():
            n = n % 900000 + 1
        numbers[project] = n
    return numbers


def to_choose(projects, numbers):
    """The projects in the order of Todoist's own list, one inside another right after it."""
    found = []

    def add(parent):
        inside = [project for project in projects.values() if not is_inbox(project) and not project.get("is_archived")
                  and (project.get("parent_id") if project.get("parent_id") in projects else None) == parent]
        for project in sorted(inside, key=lambda project: project.get("child_order") or 0):
            above = projects[parent]["name"][:40] if parent else ""
            found.append({"n": numbers[project["id"]], "name": project["name"][:80], "colour": colour(project), **({"in": above} if above else {})})
            add(project["id"])
    add(None)
    return found[:MOST_PROJECTS]


def chosen_project():
    try:
        return PROJECT_FILE.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def choose_project(n):
    projects = {project["id"]: project for project in ask_all("/projects")} if n else {}
    chosen = next((project for project, known in project_numbers(projects).items() if known == n), "")
    if n and not chosen:
        log(f"project: no project {n}")
    else:
        write_private(PROJECT_FILE, chosen)
    push(lists())


def from_notes(place):
    global reader
    if not reader or reader.place != Path(place).expanduser():
        reader = notes.Notes(place)

    def shown(task):
        colours = list(COLOURS.values())
        return {"text": task["text"][:300], "note": task["note"][:140], **{key: task[key] for key in ("priority", "due", "again", "project", "labels", "child")},
                "colour": colours[number(task["project"]) % len(colours)]}
    today, waiting = ([(task["id"], shown(task)) for task in some] for some in reader.lists())
    return today, waiting, {}


reader = None


def settings():
    return json.loads((HOME / "config.json").read_text(encoding="utf-8")).get("tasks") or {}


def place_of_notes():
    """Where the tasks are, if they are in the user's own notes."""
    chosen = settings()
    return chosen.get("notes") if chosen.get("from") == "notes" else None


def hand_over(words):
    """macOS lets one app at the reminders, not every program that app knows. So a tap goes into a folder it watches."""
    folder = HOME / "state" / "taps"
    folder.mkdir(parents=True, exist_ok=True)
    part = folder / f"{time.time_ns()}.new"
    part.write_text(" ".join(words))
    part.replace(part.with_suffix(".tap"))      # there at once and whole


def lists():
    """What the page shows."""
    place = place_of_notes()
    today, waiting, more = from_notes(place) if place else from_todoist()
    numbers = remember([task for task, _ in today[:SHOWN] + waiting[:SHOWN]])
    rows = {name: [{"n": numbers[task], **shown} for task, shown in some[:SHOWN]] for name, some in (("today", today), ("inbox", waiting))}
    while len(packed({**rows, **more})) > MOST_BYTES:      # long texts: the longer list gives way
        max(rows.values(), key=len).pop()
    shown = {**rows, **more}
    for name, everything, some in (("moreToday", today, rows["today"]), ("moreInbox", waiting, rows["inbox"])):
        if len(everything) > len(some):
            shown[name] = len(everything) - len(some)
    return shown


def packed(value):
    return json.dumps(value, ensure_ascii=False).encode("utf-8", "replace")      # the name of a file can be anything


# ---- number -> task, on this computer only

def known_ids():
    try:
        return json.loads(IDS_FILE.read_text(encoding="utf-8"))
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


def keep_number(n, task):
    """The line of a note reads differently after a change, but on the phone it is still the same task."""
    known = known_ids()
    known.pop(str(n), None)
    write_private(IDS_FILE, json.dumps({**known, str(n): task}))


def write_private(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(f"{path.name}.{os.getpid()}")
    with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as file:
        file.write(text)
    for wait in (.01, .02, .05, .1, .2, .5, 0):
        try:
            return part.replace(path)
        except PermissionError:      # Windows: somebody reads the old one, which is soon over
            if not WINDOWS or not wait:
                raise
            time.sleep(wait)


# ---- changes

DAYS = ("today", "tomorrow", "weekend", "next-week")


def target_day(what, today=None):
    """Weekend and next week are the coming Saturday and Monday, never today."""
    today = today or date.today()
    return today + timedelta(days={
        "today": 0,
        "tomorrow": 1,
        "weekend": (5 - today.weekday()) % 7 or 7,
        "next-week": 7 - today.weekday(),
    }[what])


def zone_called(name):
    """None is this computer's own zone. Python brings no list of the others, and Windows has none it can read."""
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
    try:
        return ZoneInfo(name) if name else None
    except (ZoneInfoNotFoundError, ValueError):
        return None


def due_on(due, day):
    """A task's due value moved to another day. Its time, time zone and repeat rule stay."""
    due = due or {}
    old = due.get("date") or ""
    if len(old) <= 10:
        new = day.isoformat()
    elif old.endswith("Z"):      # a time in a fixed zone is stored in UTC: move it as a local time
        zone = zone_called(due.get("timezone"))
        moment = datetime.fromisoformat(old.replace("Z", "+00:00")).astimezone(zone)
        moment = moment.replace(year=day.year, month=day.month, day=day.day, tzinfo=zone)      # None: this computer's own, summer time and all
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


def wait_for_turn(name="notes"):
    turn = open(HOME / "state" / f"{name}.lock", "w")
    if not WINDOWS:
        fcntl.flock(turn, fcntl.LOCK_EX)
        return turn
    for _ in range(300):      # Windows' own way to wait looks once a second and soon gives up. PhoneBox gives a tap 20 s
        try:
            msvcrt.locking(turn.fileno(), msvcrt.LK_NBLCK, 1)
            break
        except OSError:
            time.sleep(.05)
    return turn


def act(what, n):
    place = place_of_notes()
    if place and what != "open":      # PhoneBox runs several ticks at the same time, and they may be about the same note: one after the other
        turn = wait_for_turn()      # noqa: F841: held until this program ends
    task = known_ids().get(str(n))
    if not task or bool(place) != ("\n" in task):      # or it is from before, when the tasks came from elsewhere
        return log(f"{what}: no task {n}")
    if what == "open":
        address = notes.address(task) if place else "https://app.todoist.com/app/task/" + task
        if WINDOWS:
            from dekko_helper.main import main as helper
            return helper(["task", address])
        if sys.platform != "darwin":
            return subprocess.run([str(HOME / "bin/dekko-linux"), "task", address], check=False)
        if subprocess.run(["/usr/bin/open", address], check=False).returncode and place:      # a vault, but no Obsidian
            subprocess.run(["/usr/bin/open", task.split("\n")[0]], check=False)
        return None
    try:
        if place:
            changed = notes.change(task, what, target_day(what) if what in DAYS else None)
            if what != "done":
                keep_number(n, changed)
        elif what == "done":
            ask(f"/tasks/{task}/close", method="POST")
        else:
            change(task, what)
    except notes.Changed as problem:
        log(f"{what}: {problem}")
    finally:
        push(lists())      # also after a failure, so the phone shows what is true


# ---- the phone

def is_ours(info):
    """Whether PhoneBox runs for the user this runs for. There is one port for the whole computer: with two people signed in,
    the PhoneBox that answers may be the other's, and so may the phone. (The helper has the same function.)"""
    for place in (Path(info["configPath"]), Path(info["configPath"]).parent) if info and info.get("configPath") else ():
        try:
            return place.stat().st_uid == os.getuid() if sys.platform != "win32" else bool(place.stat())
        except FileNotFoundError:
            continue
        except OSError:      # in a home folder that is closed to us
            return False
    return True


def push(value, key="tasks"):
    address = json.loads((HOME / "config.json").read_text(encoding="utf-8"))["phonebox"]
    with DIRECT.open(address + "/api/info", timeout=5) as answer:
        if not is_ours(json.loads(whole(answer, 5))):
            raise RuntimeError("the PhoneBox that answers belongs to somebody else who is signed in")
    request = urllib.request.Request(address + "/api/push/dekko-" + key, data=packed(value), headers={"Content-Type": "application/json"})
    DIRECT.open(request, timeout=5).close()


def has_phone():
    """Whether somebody could see the tasks: a phone with PhoneBox's app, or a browser that was paired with it."""
    def ask_phonebox(path):
        with DIRECT.open(address + "/api/" + path, timeout=5) as answer:
            return json.loads(whole(answer, 5))
    address = json.loads((HOME / "config.json").read_text(encoding="utf-8"))["phonebox"]
    try:
        devices = [*ask_phonebox("phones"), *ask_phonebox("browsers")["browsers"]]
    except (OSError, ValueError, KeyError, http.client.HTTPException):
        return False
    return any(time.time() * 1000 - (device.get("lastSeen") or 0) < 20_000 for device in devices)


def idle_seconds():
    """How long nobody has touched the computer. 0 where that cannot be known."""
    try:
        if WINDOWS:
            import ctypes
            last = (ctypes.c_uint * 2)(8)      # its own size, then the time
            ctypes.windll.user32.GetLastInputInfo(last)
            return (ctypes.windll.kernel32.GetTickCount() - last[1] & 0xFFFFFFFF) / 1000
        if sys.platform != "darwin":
            return 0 if "yes" not in subprocess.run(["loginctl", "show-user", str(os.getuid()), "-p", "IdleHint"], capture_output=True, text=True, timeout=5).stdout else SLOW
        text = subprocess.run(["/usr/sbin/ioreg", "-c", "IOHIDSystem", "-d", "4"], capture_output=True, text=True, timeout=5).stdout
        return int(re.search(r'"HIDIdleTime" = (\d+)', text).group(1)) / 1e9
    except (OSError, AttributeError, subprocess.TimeoutExpired):
        return 0


def explain(error):
    """What went wrong, and whether the phone should say so. What passes by itself, such as no network, it need not."""
    if getattr(error, "code", 0) in (401, 403):
        return "Todoist refused the token. Run: dekko token", True
    if isinstance(error, PermissionError) and reader:
        return "Dekko may not read your notes" + (". Allow python3 in System Settings > Privacy & Security > Files and Folders" if sys.platform == "darwin" else ""), True
    if isinstance(error, (FileNotFoundError, NotADirectoryError)) and reader and str(error.filename) == str(reader.place):
        return "Your notes are not where they were", True
    return repr(error)[:200], False


def watch():
    sent, sent_at, next_at, trouble = None, 0, 0, None
    while True:
        now = time.time()
        if now >= next_at and not has_phone():
            next_at = now + 10
        elif now >= next_at:      # by the clock, so it runs at once when the computer wakes up
            try:
                value = lists()
                if value != sent or now - sent_at > 300:      # again every 5 min, in case one got lost
                    push(value)
                    sent, sent_at = value, now
                if trouble:
                    log("working again")
                trouble = None
            except Exception as error:      # noqa: BLE001: whatever it is, the next round tries again
                text, tell = explain(error)
                if text != trouble:
                    log(text)
                    if tell:
                        sent = None
                        try:
                            push({"today": [], "inbox": [], "problem": text})
                        except OSError:
                            text = None      # PhoneBox is not there. Say it again in the next round
                trouble = text
            took = time.time() - now
            next_at = time.time() + (max(NOTES_EVERY, took * 100) if reader else FAST if idle_seconds() < IDLE else SLOW)
        time.sleep(5)


def main(words):
    if words == ["watch"]:
        watch()
    elif words != ["sync"] and not (len(words) == 2 and words[1].isdigit() and re.fullmatch("split|project|done|open|today|tomorrow|weekend|next-week|no-date|p[1-4]", words[0])):
        sys.exit(__doc__)
    elif words[0] == "split":
        push(min(72, max(28, int(words[1]))), "tasks-split")
    elif settings().get("from") == "reminders":
        hand_over(words)
    elif words == ["sync"]:
        push(lists())
    elif words[0] == "project":
        if not place_of_notes():
            choose_project(int(words[1]))
    else:
        act(words[0], int(words[1]))


if __name__ == "__main__":
    main(sys.argv[1:])
