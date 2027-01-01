#!/usr/bin/env python3
"""The stopwatch and the timer: how long somebody really worked, today and in the last seven days.

  watch       looks every ten seconds whether the computer is locked or slept, as long as something runs, and at zero
  timer M     begins a timer of M minutes, for nothing at all
  task X      begins for a task of the Tasks page, named X for one of the user's own names (config.json, stopwatch.names).
              X is its number times 1000, and the minutes: 5045 is task 5 for 45 minutes, 5000 is a stopwatch for it
  for-task N  says what it is for: what runs, what is at zero, or what was finished a moment ago. for-name N, too. 0 is nothing
  new M       opens a small window on the computer that asks for a new name, and then begins M minutes for it, or with 0 a stopwatch
  for-new     asks for one, too, and it is for what runs, what is at zero, or what was finished a moment ago
  cancel-new  closes that window      forget N    takes the Nth of the user's own names away. Its times stay
  start N     begins what is chosen, with task N, or with 0 for no task      name N      the same with a name
  length N    chooses it: a timer of N minutes, or with 0 a stopwatch
  pause       resume      finish      undo: takes the last finish back
  more        five minutes more for the timer
  again       finishes, and begins the same once more      break: finishes, and counts five minutes that are written nowhere
  toggle      begins, pauses or goes on, for a key on the keyboard
  goal N      sound, line, tasks and inbox 0 or 1: settings, changed on the phone
  sync        sends the phone what is known, once

The phone sends only numbers, and counts by itself from the moment it is told. What runs is in state/stopwatch.json. What
is finished is in stopwatch.csv beside config.json, for everybody to read, and nowhere else.
The installer copies this file next to dekko_tasks.py and dekko_window.py, so it uses nothing but those and Python itself.
"""
import csv
import http.client
import importlib
import io
import json
import os
import re
import select
import shutil
import subprocess
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

if __package__:
    from . import tasks, window
else:
    import dekko_tasks as tasks
    import dekko_window as window

STATE = tasks.HOME / "state" / "stopwatch.json"
HISTORY = tasks.TOKEN_FILE.with_name("stopwatch.csv")
HEAD = ["from", "to", "minutes", "name"]
MARK = "\ufeff"      # tells Excel that this is UTF-8

SHORTEST = 60        # seconds; less is a wrong tap
UNDO = 60            # seconds. The phone shows it for a shorter time
NAMES = 8            # as many go to the phone, those with the most time
ROUND = 10           # seconds between two looks
NAP = 60             # seconds; a shorter sleep of the computer is none
BACK = 30 * 60       # seconds. Whoever is back by then goes on, later it ended when they left
FORGOTTEN = 3 * 3600      # seconds without a touch, on a computer that never locks
MORE = 5 * 60        # seconds a tap adds to a timer
REST = 5 * 60        # seconds of a break
AGAIN = 300          # seconds until the phone hears the same once more, in case it got lost
SOON = 60            # the same while something runs, or after the phone could not be told
LATE = .3            # seconds after zero at which it looks, so that zero is there for sure
HEARD = 30           # seconds after zero in which a sound still makes sense
LONGEST = 600        # minutes
WEEKS = 12           # as many the page shows in one of its views,
YEAR = 53 * 7        # and as many days in another
TIMES = 60           # as many names keep the length they had last
OWN = 50             # as many names the user can have (config.py)
WAIT = 120           # seconds the window waits for a new one
ENOUGH = 14          # days with something in them, before anything is said about habits

# seen: the last look, and awake: what the computer's own clock said then. left: since when it is locked or asleep.
# anyway: the time runs although it is locked, because somebody said so on the phone. choice: what Start begins, a timer of so many
# minutes or, with 0, a stopwatch. timed: the last length that was chosen. rest: when the break is over. custom: the last length that is
# not among those in the settings. times: [name, the length it had last], the newest first. asking: a window is open for a new name:
# {at: in ms, now: in seconds, why: it is not, "locked" or "nowhere", minutes: what begins then, or None, of: for which session it is}. opened: the `at` of the last one
BLANK = {"session": None, "undo": None, "unsaved": [], "seen": None, "awake": None, "left": None, "anyway": False, "choice": 0, "timed": 0, "rest": None, "custom": 0, "times": [], "asking": None, "opened": 0}
# held: why it does not run, "finger", "away" or "time": a timer at zero. length: seconds until then, 0 for a stopwatch, and asked: what it was at first
SESSION = {"name": "", "stretches": [], "since": None, "held": None, "length": 0, "asked": 0, "task": 0}      # task: its number on the Tasks page, 0 for none


# ---- the rules. They get the time and know nothing of files

def start(state, name, now, minutes=None, task=0):
    """`minutes`: 0 for a stopwatch, None for what is chosen."""
    state = finish(state, now)      # one at a time
    if minutes is not None:
        state = choose(state, now, minutes)
    length = state["choice"] * 60
    session = {**SESSION, "stretches": [], "name": name, "since": now, "length": length, "asked": length, "task": task}
    return {**state, "session": session, "undo": None, "rest": None, "times": _times(state, name, state["choice"])}


def call(state, now, name, task=0):
    """What it is for, all of it: what runs or is at zero, or what was finished a moment ago. The lines of that have to be in `unsaved`: see `act`."""
    session, last = state.get("session"), state.get("undo")
    if session:
        return {**state, "session": {**session, "name": name, "task": task}, "times": _times(state, name, session["asked"] // 60)}
    if not last or now > last["until"]:
        return state
    lines, before = [[*line[:3], name] for line in last["lines"]], state["unsaved"][:len(state["unsaved"]) - len(last["lines"])]
    return {**state, "undo": {**last, "session": {**last["session"], "name": name, "task": task}, "lines": lines, "name": name}, "unsaved": before + lines,
            "times": _times(state, name, last["session"].get("asked", 0) // 60)}


def _times(state, name, minutes):
    """With this name at the front. A stopwatch leaves the length it had."""
    if not name:
        return state.get("times", [])
    before = [one for one in state.get("times", []) if one[0] == name]
    return [[name, minutes or (before[0][1] if before else 0)], *(one for one in state.get("times", []) if one[0] != name)][:TIMES]


def choose(state, now, minutes):
    """What the next Start begins. What runs stays what it is."""
    state = {**BLANK, **state}
    return {**state, "choice": minutes, "timed": minutes or state["timed"]}


def due(state):
    """When the timer that runs is at zero. None for a stopwatch, and while it stands."""
    session = state.get("session")
    if not session or not session["since"] or not session.get("length"):
        return None
    return session["since"] + max(0, session["length"] - sum(end - begin for begin, end in session["stretches"]))


def ring(state, now):
    """A timer stops at zero, to the second, however late somebody looks. A break ends."""
    zero = due(state)
    if zero is not None and zero <= now:
        session = state["session"]
        state = {**BLANK, **state, "session": {**session, "stretches": session["stretches"] + [[session["since"], zero]], "since": None, "held": "time"}}
    if state.get("rest") and state["rest"] <= now:
        state = {**state, "rest": None}
    return state


def more(state, now):
    """Five minutes more for a timer. One at zero goes on with them."""
    state = ring(state, now)
    session = state.get("session")
    if not session or not session.get("length"):
        return state
    over = session["held"] == "time"
    return {**state, "session": {**session, "length": session["length"] + MORE, **({"since": now, "held": None} if over else {})}, "left": None if over else state["left"]}


def again(state, now):
    """The same once more, as long as it was meant to be at first."""
    session = state.get("session")
    if not session or not session.get("asked"):
        return state
    chosen = {key: state.get(key, 0) for key in ("choice", "timed")}
    return {**start(state, session["name"], now, session["asked"] // 60, session.get("task", 0)), **chosen}


def rest(state, now):
    """Finished, and then a break. It is written nowhere."""
    return {**finish(state, now), "rest": now + REST}


def pause(state, now, held="finger"):
    state = ring(state, now)
    session = state.get("session")
    if not session or not session["since"]:
        return state
    return {**BLANK, **state, "session": {**session, "stretches": _with_this(session, now), "since": None, "held": held}}


def resume(state, now):
    session = state.get("session")
    if not session or session["since"]:
        return state
    if session["held"] == "time":      # beyond zero it is a stopwatch
        session = {**session, "length": 0}
    return {**BLANK, **state, "session": {**session, "since": now, "held": None}, "left": None, "anyway": session["held"] == "away"}


def finish(state, now):
    state = {**BLANK, **ring(state, now)}
    session = state["session"]
    if not session:
        return state
    lines = lines_of({**session, "stretches": _with_this(session, now)}) if seconds(session, now) >= SHORTEST else []
    undo = {"session": session, "lines": lines, "name": session["name"], "minutes": sum(line[2] for line in lines), "until": now + UNDO}
    return {**state, "session": None, "undo": undo, "unsaved": state["unsaved"] + lines, "left": None, "anyway": False}


def undo(state, now):
    """The session goes on as if nobody had finished it. Its lines have to be in `unsaved`: see `act`."""
    last = state.get("undo")
    if not last or now > last["until"] or state.get("session"):
        return {**BLANK, **state}
    return {**state, "session": last["session"], "undo": None, "unsaved": state["unsaved"][:len(state["unsaved"]) - len(last["lines"])]}


def asleep(state, now, awake):
    """What comes of it that the computer slept, or was off, since the last time. `awake`: a clock that stands still while it does."""
    state = {**BLANK, **state}
    before, state["seen"] = state["seen"], now
    was_awake, state["awake"] = awake - (state["awake"] or 0), awake
    if not state["session"] or before is None:
        return state
    fell_asleep = before + max(0, was_awake)      # less than nothing: it was started again
    if now - fell_asleep < NAP:
        return state
    return {**pause(state, fell_asleep, "away"), "left": state["left"] or fell_asleep}


def look(state, now, locked, idle):
    """What comes of it that the computer is locked or not, and that nobody touched it for `idle` seconds."""
    state = {**BLANK, **ring(state, now)}
    if not state["session"]:
        return state
    if state["session"]["held"] == "time" and now - state["session"]["stretches"][-1][1] > BACK:
        return {**finish(state, now), "undo": None}      # nobody answered
    if not locked:
        state["anyway"] = False
    elif not state["anyway"]:
        state = {**pause(state, now, "away"), "left": state["left"] or now}
    left, touched = state["left"], max(now - idle, state["session"]["since"] or 0, *(end for _, end in state["session"]["stretches"][-1:]))
    if left and now - left > BACK:
        return {**finish(state, now), "undo": None}
    if now - touched > FORGOTTEN:
        return {**finish(pause(state, touched), touched), "undo": None}
    if left and not locked:
        state["left"] = None
        if state["session"]["held"] == "away":
            state = {**resume(state, now), "anyway": False}
    return state


def seconds(session, now):
    return sum(end - begin for begin, end in _with_this(session, now))


def _with_this(session, now):
    """All stretches, with the one that runs. A clock that was set back gives none, never less than nothing."""
    since = session["since"]
    return session["stretches"] + ([[since, max(since, now)]] if since else [])


def lines_of(session):
    """[from, to, minutes, name] for every stretch, in two parts if midnight lies in it. Rounded on what adds up, so that
    many short ones are together as long as they were."""
    lines, total, told = [], 0, 0
    for begin, end in session["stretches"]:
        while begin < end:
            midnight = int(datetime.combine(date.fromtimestamp(begin) + timedelta(days=1), datetime.min.time()).timestamp())
            until = min(end, midnight)
            total += until - begin
            minutes = (total + 30) // 60 - told
            if minutes:
                lines.append([_clock(begin), _clock(until), minutes, session["name"]])
                told += minutes
            begin = until
    return lines


def _clock(moment):
    return datetime.fromtimestamp(moment).strftime("%Y-%m-%d %H:%M")


def _lately(lines, session, today, days=7):
    """(how many days ago, minutes, name, from, to) for the last days."""
    for begin, end, minutes, name in [*lines, *(lines_of(session) if session else [])]:
        ago = (today - date.fromisoformat(begin[:10])).days
        if 0 <= ago < days:
            yield ago, minutes, name, begin, end


def week(lines, session, today):
    """Minutes of the last seven days, today last. Without the stretch that runs: the phone counts that."""
    days = [0] * 7
    for ago, minutes, *_ in _lately(lines, session, today):
        days[6 - ago] += minutes
    return days


def by_name(lines, session, today):
    """Where the time of those days went: [name, minutes], the most first."""
    names = {}
    for _, minutes, name, *_ in _lately(lines, session, today):
        names[name] = names.get(name, 0) + minutes
    return [list(item) for item in sorted(names.items(), key=lambda item: -item[1])[:NAMES]]


def numbers(lines, session, today, goal):
    """What the page draws beyond the seven bars. `goal`: minutes a day, or 0. A name is its place in what `by_name` gives, and
    one more than the last for all others together.
    parts: for each of the seven days [[name, minutes], ...]. sessions: the same days, as [from, to, name] in minutes of the day.
    last: minutes of the seven days before those. weeks and year: minutes of each day of the last twelve weeks and of 53, today last. facts
    and yearFacts: what these say."""
    order = {name: i for i, (name, _) in enumerate(by_name(lines, session, today))}
    parts, sessions = [{} for _ in range(7)], [[] for _ in range(7)]
    for ago, minutes, name, begin, _ in _lately(lines, session, today):
        first, place = _minute(begin), order.get(name, NAMES)
        parts[6 - ago][place] = parts[6 - ago].get(place, 0) + minutes
        sessions[6 - ago].append([first, first + minutes, place])
    year, weeks = _past(lines, session, today, YEAR), _past(lines, session, today, WEEKS * 7)
    return {
        "parts": [sorted(map(list, day.items())) for day in parts], "sessions": [sorted(day) for day in sessions],
        "last": sum(year[0][-14:-7]), "weeks": weeks[0], "year": year[0], "goal": goal, "facts": _facts(*weeks, goal), "yearFacts": _facts(*year, goal),
    }


def _minute(moment):
    return int(moment[11:13]) * 60 + int(moment[14:16])


def _past(lines, session, today, days):
    """The minutes of each of so many days, today last, of each stretch without a pause, and of each hour of the day."""
    each, stretches, hours = [0] * days, [], [0] * 24
    for ago, minutes, _, begin, end in _lately(lines, session, today, days):
        each[-1 - ago] += minutes
        minute, left = _minute(begin), minutes
        while left > 0:
            here = min(left, 60 - minute % 60)
            hours[minute // 60 % 24] += here
            minute, left = minute + here, left - here
        if stretches and stretches[-1][0] == begin and begin.endswith("00:00"):      # it went over midnight
            stretches[-1] = [end, stretches[-1][1] + minutes]
        else:
            stretches.append([end, minutes])
    return each, stretches, hours


def _facts(days, stretches, hours, goal):
    """The most days in a row at the goal, or with anything where there is none, the longest stretch without a pause, and the three
    hours in which most gets done. None before there are two weeks to say it from."""
    if sum(bool(day) for day in days) < ENOUGH:
        return None
    streak = best = 0
    for day in days:
        streak = streak + 1 if day >= (goal or 1) else 0
        best = max(best, streak)
    first = max(range(22), key=lambda hour: sum(hours[hour:hour + 3]))
    return {"streak": best, "longest": max(minutes for _, minutes in stretches), "hours": [first, first + 3]}


# ---- the file with the times

def saved():
    """Its lines. One that somebody changed so that it makes no sense is left out, and stays in the file."""
    lines = []
    try:
        text = _text()
    except OSError:      # it can be neither read nor written now
        return lines
    for row in csv.reader(io.StringIO(text), delimiter=_delimiter(text)):
        try:
            datetime.strptime(row[0], "%Y-%m-%d %H:%M")
            lines.append([row[0], row[1], max(0, int(row[2])), re.sub(r"^'(?=[=+@-])", "", row[3]) if len(row) > 3 else ""])
        except (ValueError, IndexError):
            continue
    return lines


def _text():
    try:
        return HISTORY.read_bytes().decode("utf-8-sig", "replace")
    except FileNotFoundError:
        return ""


def _delimiter(text):
    head = text.split("\n", 1)[0]
    return ";" if ";" in head and "," not in head else ","      # a table that was saved again in some countries


def _rows(lines, delimiter):
    """As text. No program for tables may take a title for a formula: some come from other people."""
    text = io.StringIO()
    table = csv.writer(text, delimiter=delimiter, lineterminator="\n")
    for begin, end, minutes, name in lines:
        name = " ".join(name.split())
        table.writerow([begin, end, minutes, "'" + name if name[:1] in ("=", "+", "-", "@") else name])
    return text.getvalue()


def save(lines):
    before = _text()
    new = ("" if before else MARK + ",".join(HEAD) + "\n") + ("\n" if before and not before.endswith("\n") else "") + _rows(lines, _delimiter(before))
    HISTORY.parent.mkdir(parents=True, exist_ok=True)
    with open(os.open(HISTORY, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), "ab") as file:
        file.write(new.encode())


def unsave(lines):
    """Takes these last lines out again. False if they are not the last ones any more."""
    whole, last = HISTORY.read_bytes(), _rows(lines, _delimiter(_text())).encode()
    if not whole.endswith(last):
        return False
    os.truncate(HISTORY, len(whole) - len(last))
    return True


# ---- what runs, and the phone

def read_state():
    try:
        state = json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        state = None
    state = {**BLANK, **(state if isinstance(state, dict) else {})}
    if not isinstance(state["session"], dict) or not {"name", "stretches", "since", "held"} <= state["session"].keys():
        state["session"] = None
    else:
        state["session"] = {**SESSION, **state["session"]}      # one from before there were timers has no length
    return state


def value(state, now, goal=0, chosen={}):
    """What the phone gets. `goal`: minutes a day, or 0. `chosen`: the settings of the stopwatch."""
    session, last, lines, today = state["session"], state["undo"], saved() + state["unsaved"], date.fromtimestamp(now)
    return {
        "state": "idle" if not session else "running" if session["since"] else {"away": "away", "time": "over"}.get(session["held"], "paused"),
        "name": session["name"] if session else "",
        "since": (session["since"] or 0) * 1000 if session else 0,
        "before": sum(end - begin for begin, end in session["stretches"]) * 1000 if session else 0,
        "length": session.get("length", 0) * 1000 if session else 0,
        "asked": session.get("asked", 0) // 60 if session else 0,
        "task": session.get("task", 0) if session else 0,
        "choice": state["choice"],
        "timed": state["timed"],
        "custom": state["custom"],
        "times": state["times"],
        "own": chosen.get("names") or [], "line": chosen.get("line", True), "asking": {key: state["asking"][key] for key in ("at", "why")} if _waits(state, now) else None, "opened": state["opened"],
        "sound": chosen.get("sound", True), "tasks": chosen.get("tasks", True), "inbox": chosen.get("inbox", False),
        "rest": state["rest"] * 1000 if state["rest"] else None,
        "day": today.isoformat(),
        "days": week(lines, session, today),
        "names": by_name(lines, session, today),
        **numbers(lines, session, today, goal),
        "undo": {"name": last["name"], "minutes": last["minutes"], "until": last["until"] * 1000} if last and last["until"] > now else None,
    }


def _waits(state, now):
    """Whether the window for a new name is open. One that was never closed, because the computer went off, is not."""
    return bool(state["asking"]) and 0 <= now - state["asking"]["now"] < WAIT + 10


def write_state(state):
    tasks.write_private(STATE, json.dumps(state, ensure_ascii=False))


def keep(state, now):
    """Writes everything down and tells the phone. Gives back what is wrong, if anything is."""
    trouble = ""
    if state["unsaved"]:
        try:
            save(state["unsaved"])
            state = {**state, "unsaved": []}
        except OSError as error:      # Excel on Windows keeps a file that it shows for itself. The next time will do
            trouble = f"the times wait: {error!r}"
    write_state(state)
    try:
        tasks.push(value(state, now, goal(), chosen()), "stopwatch")
    except (OSError, ValueError, KeyError, RuntimeError, http.client.HTTPException) as error:      # it runs all the same
        trouble = f"the phone was not told: {error!r}"
    return trouble[:200]


def settings():
    return json.loads((tasks.HOME / "config.json").read_text(encoding="utf-8"))


def chosen():
    """What the user has set for the stopwatch."""
    try:
        return settings().get("stopwatch") or {}
    except (OSError, ValueError):
        return {}


def goal():
    """Minutes a day that the user wants to reach. 0 is none."""
    try:
        return round(chosen().get("goal", 0) * 60)
    except TypeError:
        return 0


def choose_setting(word, value):
    """One that was changed on the phone goes into both files: the user's own, which `dekko settings` shows, and the one that is
    installed. One that is no JSON is left alone: it is the user's to correct."""
    for file in (tasks.TOKEN_FILE.with_name("config.json"), tasks.HOME / "config.json"):
        try:
            whole = json.loads(file.read_text(encoding="utf-8"))
            whole["stopwatch"] = {**(whole.get("stopwatch") or {}), word: value}
        except (OSError, ValueError, TypeError, AttributeError):
            continue
        tasks.write_private(file.resolve(), json.dumps(whole, indent=2, ensure_ascii=False) + "\n")      # it may be a link into somebody's dotfiles


def name_of(n):
    """The nth of the user's own names."""
    names = chosen().get("names") or []
    return names[n - 1] if 0 < n <= len(names) else ""


def add_name(text):
    """Puts a new one among the user's own names. Gives it back as it is there: one that differs only in capitals is no new one."""
    names = chosen().get("names") or []
    known = next((name for name in names if name.casefold() == text.casefold()), None)
    if known is None and len(names) < OWN:
        choose_setting("names", [*names, text])
    return known or text


def title_of(n):
    """The title of a task on the Tasks page. The phone knows it too, but it sends only the number."""
    try:
        with tasks.DIRECT.open(settings()["phonebox"] + "/api/push/dekko-tasks", timeout=5) as answer:
            lists = json.loads(tasks.whole(answer, 5))["data"]
        title = next((row["text"] for part in ("today", "inbox") for row in lists[part] if row["n"] == n), "")
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
        return ""
    return " ".join(re.sub(r"\*\*|__", "", re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", title)).split())[:200]


def _called(word, n):
    return "" if not n else title_of(n) if word == "for-task" else name_of(n)


def _begun(session):
    """When a session began: it tells two apart."""
    return session and (session["stretches"][0][0] if session["stretches"] else session["since"])


def _from_file(state, now):
    """With the last finished lines out of the file again, so that they can be changed. None if they are not the last ones there any more."""
    last = state["undo"]
    if last and now <= last["until"] and last["lines"] and not state["unsaved"]:
        try:
            gone = unsave(last["lines"])
        except OSError:
            gone = False
        if not gone:
            return tasks.log("undo: the file with the times was changed, or somebody has it open")
        state = {**state, "unsaved": last["lines"]}
    return state


def act(word, n=0, text=""):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    with tasks.wait_for_turn("stopwatch"):      # two quick taps stay in order
        _act(word, n, int(time.time()), text)


def _act(word, n, now, text):
    state, key, opens = read_state(), word == "toggle", False
    asked = state["asking"]
    if word == "typed" and (not asked or asked["at"] != n):      # it was taken back on the phone
        return
    ran = bool(state["session"] and state["session"]["since"])      # so the phone shows it
    state = ring(asleep(state, now, awake()), now)
    if state["left"]:      # faster than the next look
        state = look(state, now, is_locked(), 0)
    if key:
        word = "start" if not state["session"] else "pause" if ran else "resume"
    if word in SETTINGS:
        choose_setting(word, n if word == "goal" else bool(n))
    elif word in ("start", "name", "timer", "task", "named"):
        number, minutes = (n, None) if word in ("start", "name") else (0, n) if word == "timer" else divmod(n, 1000)
        by_task = word in ("start", "task")
        state = _start(state, now, (title_of(number) if by_task else name_of(number)) if number else "", minutes, number if by_task else 0)
    elif word in ("new", "for-new"):
        if not _waits(state, now) or asked["why"]:
            why = "locked" if is_locked() else "" if window.programs("", WAIT) else "nowhere"
            opens, last = not why, state["session"] or (state["undo"] or {}).get("session")
            state["opened"] = time.time_ns() // 1_000_000
            state["asking"] = {"at": state["opened"], "now": now, "why": why, "minutes": n if word == "new" else None, "of": _begun(last) if word == "for-new" else None}
    elif word == "cancel-new":
        state["asking"] = None
    elif word == "typed" and text is None:
        state["asking"]["why"] = "nowhere"
    elif word == "typed":
        state["asking"], name = None, add_name(text) if text else ""
        if name and asked["minutes"] is not None:
            state = _start(state, now, name, asked["minutes"])
        elif name and state["session"] and _begun(state["session"]) == asked["of"]:
            state = call(state, now, name)
        elif name and not state["session"] and state["undo"] and _begun(state["undo"]["session"]) == asked["of"]:
            then = min(now, max(asked["now"], state["undo"]["until"] - UNDO))      # it was asked in time, however long somebody types
            changed = _from_file(state, then)
            state = call(changed, then, name) if changed else state
    elif word == "forget":
        choose_setting("names", [name for i, name in enumerate(chosen().get("names") or [], 1) if i != n])
    elif word == "undo" or word in ("for-task", "for-name") and not state["session"]:
        state = _from_file(state, now)
        if state is None:
            return
        state = undo(state, now) if word == "undo" else call(state, now, _called(word, n), n if word == "for-task" else 0)
    elif word in ("for-task", "for-name"):
        state = call(state, now, _called(word, n), n if word == "for-task" else 0)
    elif word == "length":
        state = choose(state, now, n)
    elif word != "sync":
        state = {"pause": pause, "resume": resume, "finish": finish, "more": more, "again": again, "break": rest}[word](state, now)
    trouble = keep(state, now)
    if trouble:
        tasks.log(trouble)
    if key:
        print("The stopwatch runs" if state["session"]["since"] else "The stopwatch is paused")
    if opens:      # on its own: PhoneBox waits for this program, and nobody types that fast
        subprocess.Popen([sys.executable, __file__, "window", str(state["asking"]["at"])], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def _start(state, now, name, minutes, task=0):
    state = {**start(state, name, now, minutes, task), "anyway": is_locked()}
    if minutes and minutes not in (chosen().get("lengths") or [15, 25, 45, 60, 90]):
        state["custom"] = minutes
    return state


def ask_for_name(at):
    """The window, until somebody typed a name, closed it, or took it back on the phone. None: there was no window."""
    waits = lambda: (read_state()["asking"] or {}).get("at") == at
    act("typed", at, window.ask("What do you want to spend your time on?", WAIT, waits))


# ---- the service

def is_locked():
    if sys.platform == "darwin":
        try:
            return '"IOConsoleLocked" = Yes' in subprocess.run(["/usr/sbin/ioreg", "-n", "Root", "-d1"], capture_output=True, text=True, timeout=5).stdout
        except (OSError, subprocess.TimeoutExpired):
            return False
    system = importlib.import_module(f"dekko_helper.{'windows' if tasks.WINDOWS else 'linux'}.system")
    if not tasks.WINDOWS:
        try:      # Omarchy's lock is a part of its own shell, and logind hears nothing of that
            return system.is_locked(importlib.import_module("dekko_helper.linux.desktop").Hyprland())
        except OSError:
            pass      # another window manager
    return system.is_locked(None)


def play():
    """The sound for zero: one the system brings along."""
    try:
        if tasks.WINDOWS:
            import winsound
            winsound.PlaySound("SystemAsterisk", winsound.SND_ALIAS | winsound.SND_ASYNC)
        elif sys.platform == "darwin":
            subprocess.Popen(["/usr/bin/afplay", "/System/Library/Sounds/Glass.aiff"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            sound = "/usr/share/sounds/freedesktop/stereo/complete.oga"
            player = next((found for found in map(shutil.which, ("pw-play", "paplay")) if found), None)
            if player and os.path.exists(sound):
                subprocess.Popen([player, sound], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except (OSError, RuntimeError) as error:      # the phone says it all the same
        tasks.log(f"no sound: {error!r}")


def rang(before, state, now):
    """Whether a timer came to zero or a break to its end between these two, a moment ago."""
    session, zero = state["session"], None
    if session and session["held"] == "time" and (before["session"] or {}).get("held") != "time":
        zero = session["stretches"][-1][1]
    elif before["rest"] and not state["rest"]:
        zero = before["rest"]
    return zero is not None and 0 <= now - zero < HEARD


_desktop = {"link": None, "next": 0}      # Linux: what says that nobody is there, for as long as something runs. Without one, when to try again


def untouched():
    """Seconds since somebody touched the computer. Linux says only that nobody is there, so there it is tasks.IDLE or nothing.
    The desktop itself is asked: logind hears of it from some of them only."""
    if sys.platform == "darwin" or tasks.WINDOWS:
        return tasks.idle_seconds()
    now = time.monotonic()
    try:
        if not _desktop["link"] and now >= _desktop["next"]:
            importlib.import_module("dekko_helper.linux.programs").get_ready(newer=True)      # this may have been started before the desktop, or in the session before
            _desktop["link"] = importlib.import_module("dekko_helper.linux.idle").watch({"away": tasks.IDLE})
        while _desktop["link"] and select.select([_desktop["link"]], [], [], 0)[0]:
            _desktop["link"].read()
    except OSError:
        let_go()
        _desktop["next"] = now + AGAIN
    return tasks.IDLE if _desktop["link"] and _desktop["link"].now["away"] else tasks.idle_seconds()


def let_go():
    if _desktop["link"]:
        _desktop["link"].close()
        _desktop["link"] = None


def is_dark():
    """Whether the screens are off. A Mac wakes up now and then in its sleep to look after itself, and nobody is there."""
    if sys.platform != "darwin":
        return False
    import ctypes
    screens = ctypes.CDLL("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
    return bool(screens.CGDisplayIsAsleep(ctypes.c_uint32(screens.CGMainDisplayID())))


def awake():
    """Seconds since the computer was started, without those it slept."""
    if tasks.WINDOWS:
        import ctypes
        ticks = ctypes.c_ulonglong()
        ctypes.windll.kernel32.QueryUnbiasedInterruptTime(ctypes.byref(ticks))
        return ticks.value // 10 ** 7
    return int(time.clock_gettime(time.CLOCK_UPTIME_RAW if sys.platform == "darwin" else time.CLOCK_MONOTONIC))


def one_round(known):
    """One look. `known` is what the round before gave: what the phone has, when it was sent, since when nobody touched the computer, what was wrong."""
    sent, sent_at, still, trouble = known
    turn, now, state = tasks.wait_for_turn("stopwatch"), int(time.time()), read_state()
    try:
        before = state
        if state["session"]:
            idle = untouched()
            still = (still or now - idle) if idle >= tasks.IDLE else None      # Linux says only that nobody is there, not for how long
            state = asleep(state, now, awake())
            state = look(state, now, is_locked() or bool(state["left"]) and is_dark(), now - still if still else idle)
            write_state(state)
        else:
            let_go()
            if state["rest"]:
                state = ring(state, now)
                write_state(state)
        news = [{key: state[key] for key in ("session", "unsaved", "choice", "rest")}, date.fromtimestamp(now).isoformat()]
        if news != sent or now - sent_at > (SOON if state["session"] or trouble else AGAIN) or now < sent_at:
            wrong = keep(state, now)
            if wrong and wrong != trouble:
                tasks.log(wrong)
            sent, sent_at, trouble = [{**news[0], "unsaved": read_state()["unsaved"]}, news[1]], now, wrong
        if rang(before, state, now) and not is_locked() and chosen().get("sound", True):
            play()
    finally:
        turn.close()
    return sent, sent_at, still, trouble


def until_next_look(now):
    """Seconds. A timer is at zero when it is, and not up to ten seconds later."""
    state = read_state()
    moment = due(state) or state["rest"]
    return min(ROUND, max(0, moment - now) + LATE) if moment else ROUND


def watch():
    STATE.parent.mkdir(parents=True, exist_ok=True)
    known = None, 0, None, ""
    while True:
        known = one_round(known)
        time.sleep(until_next_look(time.time()))


SETTINGS = ("goal", "sound", "line", "tasks", "inbox")
NUMBERS = {"start": range(10 ** 9), "name": range(1, 100), "timer": range(1, LONGEST + 1), "length": range(LONGEST + 1), "for-task": range(10 ** 9), "for-name": range(100), "goal": range(25), "sound": range(2), "line": range(2), "tasks": range(2), "inbox": range(2),
           "new": range(LONGEST + 1), "forget": range(1, 1000)}


def is_said(word, n):
    """Whether the phone may say this."""
    if word in ("task", "named"):
        return n >= 1000 and n % 1000 <= LONGEST
    return n in NUMBERS.get(word, ())


def main(words):
    if len(words) == 2 and words[1].isdigit() and is_said(words[0], int(words[1])):
        act(words[0], int(words[1]))
    elif words == ["watch"]:
        watch()
    elif len(words) == 2 and words[0] == "window" and words[1].isdigit():
        ask_for_name(int(words[1]))
    elif words == ["toggle"] and not chosen().get("enabled"):
        sys.exit("The stopwatch is off. Turn it on in dekko settings.")
    elif len(words) == 1 and re.fullmatch("pause|resume|finish|undo|more|again|break|toggle|sync|for-new|cancel-new", words[0]):
        act(words[0])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
