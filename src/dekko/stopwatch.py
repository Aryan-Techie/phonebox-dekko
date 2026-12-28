#!/usr/bin/env python3
"""The stopwatch: how long somebody really worked, today and in the last seven days.

  start N     begins, with task N of the Tasks page, or with 0 for no task
  name N      begins, with the Nth of the user's own names (config.json, stopwatch.names)
  pause       resume      finish      undo: takes the last finish back
  toggle      begins, pauses or goes on, for a key on the keyboard
  sync        sends the phone what is known, once

The phone sends only numbers, and counts by itself from the moment it is told. What runs is in state/stopwatch.json. What
is finished is in stopwatch.csv beside config.json, for everybody to read, and nowhere else.
The installer copies this file next to dekko_tasks.py, so it uses nothing but that and Python itself.
"""
import csv
import http.client
import io
import json
import os
import re
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

if __package__:
    from . import tasks
else:
    import dekko_tasks as tasks

STATE = tasks.HOME / "state" / "stopwatch.json"
HISTORY = tasks.TOKEN_FILE.with_name("stopwatch.csv")
HEAD = ["from", "to", "minutes", "name"]
MARK = "\ufeff"      # tells Excel that this is UTF-8

SHORTEST = 60        # seconds; less is a wrong tap
UNDO = 60            # seconds. The phone shows it for a shorter time
NAMES = 8            # as many go to the phone, those with the most time
BLANK = {"session": None, "undo": None, "unsaved": []}
SESSION = {"name": "", "stretches": [], "since": None, "held": None}      # held: why it does not run


# ---- the rules. They get the time and know nothing of files

def start(state, name, now):
    state = finish(state, now)      # one at a time
    return {**state, "session": {**SESSION, "stretches": [], "name": name, "since": now}, "undo": None}


def pause(state, now, held="finger"):
    session = state.get("session")
    if not session or not session["since"]:
        return state
    return {**BLANK, **state, "session": {**session, "stretches": _with_this(session, now), "since": None, "held": held}}


def resume(state, now):
    session = state.get("session")
    if not session or session["since"]:
        return state
    return {**BLANK, **state, "session": {**session, "since": now, "held": None}}


def finish(state, now):
    state = {**BLANK, **state}
    session = state["session"]
    if not session:
        return state
    lines = lines_of({**session, "stretches": _with_this(session, now)}) if seconds(session, now) >= SHORTEST else []
    undo = {"session": session, "lines": lines, "name": session["name"], "minutes": sum(line[2] for line in lines), "until": now + UNDO}
    return {**state, "session": None, "undo": undo, "unsaved": state["unsaved"] + lines}


def undo(state, now):
    """The session goes on as if nobody had finished it. Its lines have to be in `unsaved`: see `act`."""
    last = state.get("undo")
    if not last or now > last["until"] or state.get("session"):
        return {**BLANK, **state}
    return {**state, "session": last["session"], "undo": None, "unsaved": state["unsaved"][:len(state["unsaved"]) - len(last["lines"])]}


def seconds(session, now):
    return sum(end - begin for begin, end in _with_this(session, now))


def _with_this(session, now):
    """All stretches, with the one that runs. A clock that was set back gives none, never less than nothing."""
    since = session["since"]
    return session["stretches"] + ([[since, now]] if since and now > since else [])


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


def _lately(lines, session, today):
    """(how many days ago, minutes, name) for the last seven days."""
    for begin, _, minutes, name in [*lines, *(lines_of(session) if session else [])]:
        ago = (today - date.fromisoformat(begin[:10])).days
        if 0 <= ago < 7:
            yield ago, minutes, name


def week(lines, session, today):
    """Minutes of the last seven days, today last. Without the stretch that runs: the phone counts that."""
    days = [0] * 7
    for ago, minutes, _ in _lately(lines, session, today):
        days[6 - ago] += minutes
    return days


def by_name(lines, session, today):
    """Where the time of those days went: [name, minutes], the most first."""
    names = {}
    for _, minutes, name in _lately(lines, session, today):
        names[name] = names.get(name, 0) + minutes
    return [list(item) for item in sorted(names.items(), key=lambda item: -item[1])[:NAMES]]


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
    if not isinstance(state["session"], dict) or not SESSION.keys() <= state["session"].keys():
        state["session"] = None
    return state


def value(state, now):
    """What the phone gets."""
    session, last, lines, today = state["session"], state["undo"], saved() + state["unsaved"], date.fromtimestamp(now)
    return {
        "state": "idle" if not session else "running" if session["since"] else "away" if session["held"] == "away" else "paused",
        "name": session["name"] if session else "",
        "since": (session["since"] or 0) * 1000 if session else 0,
        "before": sum(end - begin for begin, end in session["stretches"]) * 1000 if session else 0,
        "day": today.isoformat(),
        "days": week(lines, session, today),
        "names": by_name(lines, session, today),
        "undo": {"name": last["name"], "minutes": last["minutes"], "until": last["until"] * 1000} if last and last["until"] > now else None,
    }


def keep(state, now):
    """Writes everything down and tells the phone."""
    if state["unsaved"]:
        try:
            save(state["unsaved"])
            state = {**state, "unsaved": []}
        except OSError as error:      # Excel on Windows keeps a file that it shows for itself. The next time will do
            tasks.log(f"the times wait: {error!r}"[:200])
    tasks.write_private(STATE, json.dumps(state, ensure_ascii=False))
    try:
        tasks.push(value(state, now), "stopwatch")
    except (OSError, ValueError, KeyError, RuntimeError, http.client.HTTPException) as error:      # it runs all the same
        tasks.log(f"the phone was not told: {error!r}"[:200])
    return state


def settings():
    return json.loads((tasks.HOME / "config.json").read_text(encoding="utf-8"))


def name_of(n):
    """The nth of the user's own names."""
    names = (settings().get("stopwatch") or {}).get("names") or []
    return names[n - 1] if 0 < n <= len(names) else ""


def title_of(n):
    """The title of a task on the Tasks page. The phone knows it too, but it sends only the number."""
    try:
        with tasks.DIRECT.open(settings()["phonebox"] + "/api/push/dekko-tasks", timeout=5) as answer:
            lists = json.loads(tasks.whole(answer, 5))["data"]
        title = next((row["text"] for part in ("today", "inbox") for row in lists[part] if row["n"] == n), "")
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
        return ""
    return " ".join(re.sub(r"\*\*|__", "", re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", title)).split())[:200]


def act(word, n=0):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    turn = tasks.wait_for_turn("stopwatch")      # noqa: F841: held until this program ends, so that two quick taps stay in order
    state, now = read_state(), int(time.time())
    if word == "toggle":
        word = "start" if not state["session"] else "pause" if state["session"]["since"] else "resume"
    if word in ("start", "name"):
        state = start(state, (title_of(n) if n else "") if word == "start" else name_of(n), now)
    elif word == "undo":
        last = state["undo"]
        if last and now <= last["until"] and last["lines"] and not state["unsaved"]:
            try:
                gone = unsave(last["lines"])
            except OSError:
                gone = False
            if not gone:
                return tasks.log("undo: the file with the times was changed, or somebody has it open")
            state = {**state, "unsaved": last["lines"]}
        state = undo(state, now)
    elif word != "sync":
        state = {"pause": pause, "resume": resume, "finish": finish}[word](state, now)
    return keep(state, now)


def main(words):
    if len(words) == 2 and re.fullmatch("start|name", words[0]) and words[1].isdigit() and (words[0] == "start" or int(words[1])):
        act(words[0], int(words[1]))
    elif len(words) == 1 and re.fullmatch("pause|resume|finish|undo|toggle|sync", words[0]):
        act(words[0])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
