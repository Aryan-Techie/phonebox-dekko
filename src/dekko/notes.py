"""Tasks from your own notes: a Markdown file, a folder of them such as an Obsidian vault, or a todo.txt.

In Markdown a task is a line with an empty box: "- [ ] Water the plants". Dates, priorities and repeat rules are read, and written
back, the way Obsidian's Tasks plugin has them ("📅 2026-12-25 ⏫ 🔁 every week") or Dataview ("[due:: 2026-12-25]").
In a todo.txt every line is a task: "(A) Water the plants +House due:2026-12-25".

Nothing here touches the network. A tap changes the one line it was about, and only if that line still reads as it did on the phone.
The installer copies this file into place beside tasks.py, so it uses nothing but Python itself.
"""
import calendar
import codecs
import json
import os
import re
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import quote

MOST_BYTES = 2_000_000      # a longer file is no note
DAYS_BACK = 7               # open tasks in the daily notes of the last week still count
AWAY = 0x40000000           # macOS: the file is in iCloud and not on this Mac. Reading it would fetch it
AWAY_ON_WINDOWS = 0x401000  # the same with OneDrive

DATE = r"(\d{4}-\d\d-\d\d)"
BOX = re.compile(r"^((?:\s*>)*)(\s*)((?:[-*+]|\d+[.)])\s+)\[([ /])\]\s+(\S.*?)\s*$")
HEADING = re.compile(r"^#{1,6}\s+(.+?)\s*#*$")
QUOTE = re.compile(r"(?:\s*>)*")
FENCE = re.compile(r"\s*(`{3,}(?=[^`]*$)|~{3,})(.*)")      # with more of ` after it, it is code within a line
BLOCK = re.compile(r"\s+\^[A-Za-z0-9-]+$")
TAGS = re.compile(r"((?:\s+|^)#[^\s#]+)+\s*$")


def _mark(signs, word, value=DATE):
    return re.compile(rf"\s*(?:(?:{signs})\ufe0f?\s*{value}|[\[(]{word}::\s*{value}\s*[\])])")


DATES = {"due": re.compile(_mark("📅|📆|🗓", "due").pattern + rf"|\s*@\{{{DATE}\}}"),      # the last one is the Kanban plugin's
         "scheduled": _mark("⏳|⌛", "scheduled"), "start": _mark("🛫", "start"), "created": _mark("➕", "created")}
RULE = _mark("🔁", "repeat", r"([A-Za-z][A-Za-z0-9, !]*)")
LEVEL = re.compile(r"\s*(?:(🔺|⏫|🔼|🔽|⏬)\ufe0f?|[\[(]priority::\s*(\w+)\s*[\])])")
LEVELS = {"🔺": 1, "highest": 1, "⏫": 2, "high": 2, "🔼": 3, "medium": 3}
SIGNS, WORDS = {1: "🔺", 2: "⏫", 3: "🔼"}, {1: "highest", 2: "high", 3: "medium"}
LINKS = re.compile(r"\s*(?:(?:🆔|⛔)\ufe0f?\s*[\w,-]+|[\[(](?:id|dependsOn)::[^\])]*[\])])")      # to other tasks
OTHER = re.compile(r"\s*(?:🏁\ufe0f?\s*\w+|[\[(]onCompletion::[^\])]*[\])]|%%.*?%%|<!--.*?-->)")
FIELD = re.compile(r"[\[(](?:due|scheduled|start|created|repeat|priority)::")

TXT = re.compile(r"^(?:\(([A-Z])\) )?(?:" + DATE + r" )?(\S.*?)\s*$")
TXT_DATES = {"due": re.compile(r"(?:^|\s+)due:" + DATE + r"(?!\S)"), "start": re.compile(r"(?:^|\s+)t:" + DATE + r"(?!\S)")}
TXT_RULE = re.compile(r"(?:^|\s+)rec:(\+?)(\d+)([bdwmy])(?!\S)")

REPEAT = re.compile(r"every (?:(\d+) |(other) )?(day|week|month|year|weekday)s?(?: on (?:the )?(.+?))?( when done)?!?")
WEEK = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


class Changed(Exception):
    """The line is not there any more as it was on the phone, so nothing was done to it."""


# ---- one line

def day(text):
    try:
        return date.fromisoformat(text) if text else None
    except ValueError:
        return None


def spelling(data):
    """How a file is written, and the mark it starts with. Windows PowerShell's >> makes UTF-16."""
    for mark, name in ((codecs.BOM_UTF8, "utf-8"), (codecs.BOM_UTF16_LE, "utf-16-le"), (codecs.BOM_UTF16_BE, "utf-16-be")):
        if data.startswith(mark):
            return name, mark
    return "utf-8", b""


def value(found):
    return found[found.lastindex].strip() if found else ""


def clean(text):
    """The text without the marks of Markdown and Obsidian that the page does not know."""
    text = re.sub(r"!?\[\[([^\]|]*\|)?([^\]]+)\]\]", lambda link: link[2] if link[1] else link[2].split("#")[0] or link[2], text)
    return re.sub(r"==|`", "", text).strip()


def markdown(body):
    """What the words after the box say. None if they say nothing."""
    rest, dates = BLOCK.sub("", body), {}
    for name, one in DATES.items():
        dates[name] = day(value(one.search(rest)))
        rest = one.sub("", rest)
    rule, level = value(RULE.search(rest)), value(LEVEL.search(rest))
    rest = OTHER.sub("", LINKS.sub("", LEVEL.sub("", RULE.sub("", rest)))).strip()
    tags = TAGS.search(rest)
    words, labels = (rest[:tags.start()], tags[0].split()) if tags and tags.start() else (rest, [])
    return {"text": clean(words), "labels": [label[1:] for label in labels], "priority": LEVELS.get(level.lower(), 4), "again": rule, **dates} if clean(words) else None


def plain_text(line):
    """A line of a todo.txt."""
    found = TXT.match(line)
    if not found or line.startswith("x "):
        return None
    rest = found[3]
    dates = {name: day(value(one.search(rest))) for name, one in TXT_DATES.items()}
    rule = TXT_RULE.search(rest)
    for one in (*TXT_DATES.values(), TXT_RULE):
        rest = one.sub("", rest)
    words = rest.split()
    projects, places = ([word[1:] for word in words if word[0] == sign and len(word) > 1] for sign in "+@")
    text = " ".join(word for word in words if word[0] not in "+@" or len(word) == 1)
    names = {"b": "weekday", "d": "day", "w": "week", "m": "month", "y": "year"}
    again = "every " + (f"{rule[2]} {names[rule[3]]}s" if rule[2] != "1" else names[rule[3]]) if rule else ""
    return {"text": text, "labels": places, "priority": {"A": 1, "B": 2, "C": 3}.get(found[1], 4), "again": again, "project": projects[0] if projects else "",
            "scheduled": None, **dates} if text else None


def add(body, sign, word, what, dataview):
    """Marks belong at the end, but before the name of the block."""
    block = BLOCK.search(body)
    end = block.start() if block else len(body)
    return body[:end].rstrip() + (f" [{word}:: {what}]" if dataview else f" {sign} {what}".rstrip()) + body[end:]


def put(found, text, new):
    """The text with another value in a mark that is there."""
    return text[:found.start(found.lastindex)] + new + text[found.end(found.lastindex):]


# ---- the next time

def months_on(start, count, wanted):
    year, month = divmod(start.year * 12 + start.month - 1 + count, 12)
    return date(year, month + 1, min(wanted, calendar.monthrange(year, month + 1)[1]))


def working_days_on(start, count):
    while count:
        start += timedelta(days=1)
        count -= start.weekday() < 5
    return start


def next_day(rule, start, today):
    """The day after `start` on which it is due again. None for a rule that is not known here."""
    found = REPEAT.fullmatch(" ".join(rule.lower().split()))
    if not found:
        return None
    count, unit, on = int(found[1] or (2 if found[2] else 1)), found[3], found[4]
    if found[5]:
        start = today
    if not count or (on and unit not in ("week", "month")):
        return None
    if unit in ("day", "weekday"):
        return start + timedelta(days=count) if unit == "day" else working_days_on(start, count)
    if unit == "week" and on:
        names = [name for name in re.split(r",\s*(?:and )?| and ", on) if name]
        days = sorted(i for name in names for i, known in enumerate(WEEK) if len(name) > 2 and known.startswith(name.rstrip("s")))
        if len(days) != len(names):
            return None
        later, monday = [i for i in days if i > start.weekday()], start - timedelta(days=start.weekday())
        return monday + timedelta(days=later[0] if later else 7 * count + days[0])
    if unit == "week":
        return start + timedelta(weeks=count)
    if unit == "month" and on:
        wanted = 31 if on in ("last", "last day") else int(re.sub(r"(st|nd|rd|th)$", "", on)) if re.fullmatch(r"\d+(st|nd|rd|th)?", on) else 0
        if not 1 <= wanted <= 31:
            return None
        same = months_on(start, 0, wanted)
        return same if same > start else months_on(start, count, wanted)
    return months_on(start, count * (12 if unit == "year" else 1), start.day)


def moved_on(body, marks, rule, today):
    """The body of the next one, with all its dates moved by the same number of days."""
    dates = {name: day(value(marks[name].search(body))) for name in ("due", "scheduled", "start") if name in marks}
    base = dates.get("due") or dates.get("scheduled") or dates.get("start")
    later = next_day(rule, base or today, today)
    if not later:
        raise Changed(f"“{rule}” is no rule that is known here, so this one has to be ticked off in the note")
    for name, was in dates.items():
        if was:
            body = put(marks[name].search(body), body, (was + (later - base)).isoformat())
    if "created" in marks and marks["created"].search(body):
        body = put(marks["created"].search(body), body, today.isoformat())
    return body


# ---- a change to one line. Each returns the lines that take its place.

def change_markdown(line, what, target, today, vault):
    quoted, indent, bullet, _, body = BOX.match(line).groups()
    head, dataview = quoted + indent + bullet, bool(FIELD.search(body)) or vault["dataview"]
    known = markdown(body)
    if what == "done":
        stamped = vault["stamp"] or any(one.search(body) for one in (*DATES.values(), RULE, LEVEL))
        lines = [f"{head}[x] {add(body, '✅', 'completion', today.isoformat(), dataview) if stamped else body}"]
        if known["again"]:
            once = LINKS.sub("", BLOCK.sub("", body))      # what names this one task is not for the next
            lines.insert(1 if vault["below"] else 0, f"{head}[ ] {moved_on(once, DATES, known['again'], today)}")
        return lines
    if what[0] == "p":
        body, level = LEVEL.sub("", body), int(what[1])
        body = add(body, SIGNS[level], "priority", WORDS[level] if dataview else "", dataview) if level < 4 else body
    elif not target:
        body = DATES["scheduled"].sub("", DATES["due"].sub("", body))
    else:
        planned = known["scheduled"] and (not known["due"] or known["scheduled"] < known["due"])
        found = DATES["scheduled" if planned else "due"].search(body)
        body = put(found, body, target.isoformat()) if found else add(body, "📅", "due", target.isoformat(), dataview)
    return [f"{head}[{BOX.match(line)[4]}] {body.lstrip()}"]


def change_plain_text(line, what, target, today, _):
    level, made, body = TXT.match(line).groups()
    if what == "done":
        lines, rule = [f"x {today} " + (f"{made} " if made else "") + body + (f" pri:{level}" if level else "")], TXT_RULE.search(body)
        if rule:
            again = plain_text(line)["again"] + ("" if rule[1] else " when done")
            lines.insert(0, (f"({level}) " if level else "") + (f"{today} " if made else "") + moved_on(body, TXT_DATES, again, today))
        return lines
    if what[0] == "p":
        level = " ABC"[int(what[1])] if what != "p4" else None
    elif not target:
        body = TXT_DATES["due"].sub("", body)
    else:
        found = TXT_DATES["due"].search(body)
        body = put(found, body, target.isoformat()) if found else f"{body} due:{target}"
    return [(f"({level}) " if level else "") + (f"{made} " if made else "") + body.strip()]


# ---- the notes

def vault_of(place):
    """How this Obsidian vault is set up, if it is one: which tasks count, how they are written, and what is not to be shown."""
    home = next((folder for folder in (place, *place.parents) if (folder / ".obsidian").is_dir()), None)

    def read(name):
        try:
            found = json.loads((home / ".obsidian" / name).read_text(encoding="utf-8"))
            return found if isinstance(found, dict) else {}
        except (OSError, ValueError):
            return {}
    plugin = home is not None and (home / ".obsidian/plugins/obsidian-tasks-plugin").is_dir()
    tasks = read("plugins/obsidian-tasks-plugin/data.json") if plugin else {}
    hidden = [read("templates.json").get("folder"), read("plugins/templater-obsidian/data.json").get("templates_folder"), *(read("app.json").get("userIgnoreFilters") or [])] if home else []
    return {"home": home, "stamp": plugin and tasks.get("setDoneDate", True) is not False, "filter": str(tasks.get("globalFilter") or ""),
            "dataview": tasks.get("taskFormat") == "dataview", "below": tasks.get("recurrenceOnNextLine") is True,
            "hidden": [str(one).strip("/") for one in hidden if one and str(one).strip("/") and not str(one).startswith("/")]}


class Notes:
    """The tasks in a file or a folder. What it has read it keeps, and reads again only what has changed."""

    def __init__(self, place):
        self.place, self.kept = Path(place).expanduser(), {}

    def files(self, vault):
        if self.place.is_file():
            return [self.place]
        os.listdir(self.place)      # says so if it is not there or may not be read. The walk would find nothing and say nothing
        found = []
        for folder, inside, names in os.walk(self.place):
            inside[:] = [name for name in inside if name[0] != "." and name != "node_modules" and not self.is_hidden(Path(folder, name), vault)]
            found += [Path(folder, name) for name in names if (name.endswith(".md") or name == "todo.txt") and name[0] != "." and not self.is_hidden(Path(folder, name), vault)]
        return found

    @staticmethod
    def is_hidden(path, vault):
        inside = path.relative_to(vault["home"]).as_posix() if vault["home"] and vault["home"] in path.parents else ""
        return any(inside == one or inside.startswith(one + "/") for one in vault["hidden"]) if inside else False

    def read(self, path, vault):
        """Every open task of a file: where it is and what it says."""
        about = path.stat()
        if about.st_size > MOST_BYTES or getattr(about, "st_flags", 0) & AWAY or getattr(about, "st_file_attributes", 0) & AWAY_ON_WINDOWS:
            return 0, []
        key = (about.st_mtime_ns, about.st_size, vault["filter"])
        if self.kept.get(path, (None,))[0] != key:
            self.kept[path] = (key, about.st_mtime, self.parse(path, vault))
        return self.kept[path][1:]

    def parse(self, path, vault):
        data = path.read_bytes()
        is_text = path.suffix == ".txt"
        name, mark = spelling(data)
        if name == "utf-8" and not is_text and b"[ ]" not in data and b"[/]" not in data:
            return []
        lines = [line.rstrip("\r") for line in data[len(mark):].decode(name, "replace").split("\n")]
        found, times, heading, fence, depths, quoted = [], {}, "", None, [], 0
        for i, line in enumerate(lines):
            if is_text:
                task = plain_text(line)
            else:
                quote = QUOTE.match(line)
                mark, deep = FENCE.match(line, quote.end()), quote[0].count(">")
                if fence and deep >= fence[0]:      # a quote that ends also ends the block in it
                    if mark and deep == fence[0] and mark[1].startswith(fence[1]) and not mark[2].strip():
                        fence = None
                    continue
                fence = (deep, mark[1]) if mark else None
                if fence:
                    continue
                title, box = HEADING.match(line), BOX.match(line)
                heading = clean(title[1]) if title else heading
                if not box or vault["filter"] not in box[5]:
                    if line.strip() and not line.startswith((" ", "\t", ">")):
                        depths = []
                    continue
                task = markdown(box[5])
                if task:
                    depth, was, quoted = len(box[2].expandtabs(4)), quoted, box[1].count(">")
                    depths = [one for one in depths if one < depth and quoted == was]
                    below = lines[i + 1] if i + 1 < len(lines) else ""
                    has_note = len(below.expandtabs(4)) - len(below.expandtabs(4).lstrip()) > depth and not re.match(r"\s*(?:[-*+]|\d+[.)])\s+\[.\]", below)
                    task.update(project=heading if path == self.place else path.stem, child=bool(depths),
                                note=clean(re.sub(r"^\s*(?:[-*+]|\d+[.)])\s+", "", below)) if has_note else "",
                                labels=[label for label in task["labels"] if "#" + label != vault["filter"]])
                    task["text"] = " ".join(task["text"].replace(vault["filter"], "").split()) if vault["filter"] else task["text"]
                    depths.append(depth)
            if task and task["text"] and "\ufffd" not in line and "\0" not in line:      # not what is written in another way than the rest
                times[line] = times.get(line, -1) + 1
                found.append({"note": "", "child": False, **task, "id": f"{path}\n{times[line]}\n{line}"})
        return found

    def lists(self, today=None):
        """Two lists of tasks: for today or late, and without a day."""
        today, vault, now, waiting = today or date.today(), vault_of(self.place), [], []
        files = self.files(vault)
        for path in files:
            try:
                changed, tasks = self.read(path, vault)
            except OSError:      # gone since the walk, or not to be read
                continue
            daily = day(path.name[:10]) if path.suffix == ".md" else None      # a note named after its day
            for order, task in enumerate(tasks):
                due = task["due"] or task["scheduled"]
                if task["due"] and task["scheduled"] and task["scheduled"] < task["due"]:      # planned for before it is due, and late only when it is due
                    due = min(task["due"], max(task["scheduled"], today)) if task["scheduled"] < today else task["scheduled"]
                if not due and daily:
                    if not today - timedelta(days=DAYS_BACK) <= daily <= today:
                        continue
                    due = daily
                shown = {**task, "due": due.isoformat() if due else None, "project": "" if daily and path != self.place else task["project"]}
                if due and due <= today:
                    now.append(((due, task["priority"], -changed, order), shown))
                elif not due and not (task["start"] and task["start"] > today):
                    waiting.append(((-changed, str(path), order), shown))
        self.kept = {path: self.kept[path] for path in files if path in self.kept}
        return tuple([shown for _, shown in sorted(some, key=lambda one: one[0])] for some in (now, waiting))


def change(task, what, target=None, today=None):
    """Does what a tap asked for, to the one line it was about. Returns what the task is known by from now on."""
    name, times, line = task.split("\n", 2)
    path = Path(name)
    data = path.read_bytes()
    spelled, mark = spelling(data)
    kept = "surrogateescape" if spelled == "utf-8" else "surrogatepass"      # what is no text comes through as it is
    lines = data[len(mark):].decode(spelled, kept).split("\n")
    same = [i for i, one in enumerate(lines) if one.rstrip("\r") == line]
    if not same:
        raise Changed("the note was changed in the meantime")
    i = same[min(int(times), len(same) - 1)]
    edit = change_plain_text if path.suffix == ".txt" else change_markdown
    new = edit(line, what, target, today or date.today(), vault_of(path.parent))
    end = "\r" if lines[i].endswith("\r") else ""
    lines[i:i + 1] = [one + end for one in new]
    with open(path, "r+b") as file:      # in place: what else belongs to the file, such as its tags in the Finder, stays
        if file.read() != data:
            raise Changed("the note was saved in this very moment")
        file.seek(0)
        file.write(mark + "\n".join(lines).encode(spelled, kept))
        file.truncate()
    return f"{name}\n{sum(one.rstrip(chr(13)) == new[0] for one in lines[:i])}\n{new[0]}"


def address(task):
    """What opens the note: Obsidian if it is in one of its vaults, or whatever opens such files here."""
    path = Path(task.split("\n", 1)[0])
    return "obsidian://open?path=" + quote(str(path), safe="") if vault_of(path.parent)["home"] else str(path)


def vaults(home=None):
    """The folders Obsidian knows on this computer, the one used last first."""
    home = Path(home or "~").expanduser()
    for place in ("Library/Application Support/obsidian", "AppData/Roaming/obsidian", ".config/obsidian", ".var/app/md.obsidian.Obsidian/config/obsidian"):
        try:
            known = json.loads((home / place / "obsidian.json").read_text(encoding="utf-8"))["vaults"].values()
            return [one["path"] for one in sorted(known, key=lambda one: -one.get("ts", 0)) if Path(one["path"]).is_dir()]
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            continue
    return []
