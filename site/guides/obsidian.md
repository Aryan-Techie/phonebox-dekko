title: How to see and tick off your Obsidian tasks on an old phone
heading: Your notes, ticked off from the desk
tab: Obsidian tasks on an old phone beside your keyboard, without an account
description: Dekko shows the open tasks of an Obsidian vault, a Markdown file or a todo.txt on an old phone beside the keyboard. A tap ticks the line in your note. What it reads, what it writes, and what it leaves alone.
short: The open tasks of your vault, a Markdown file or a todo.txt, beside the keyboard. A tap ticks the line in the note.
answer: Dekko finds every open task in your vault and shows on an old phone what is for today and what has no date. Tick one there, and the box in your note is ticked. No account, no plugin and no network: it reads the files on your own computer.
date: 2026-12-25
order: 8
shape: tick
next: old-iphone what-to-do second-monitor
---
![A tap on the circle of a task on the phone, and in the note behind it the box is ticked](loop-notes.webp "The wait is cut short here. In truth the tick waits six seconds, so that you can take it back")

## What you see

Two lists. **Today** has everything that is for today or late, from all of your notes. **No date** has the rest, with the notes you changed last at the top.

Each task shows the note it is in, its tags, its priority and whether it repeats. Edit a note on the computer, and the phone has it five seconds later.

- **Tap the circle** to tick it off. You have six seconds to change your mind
- **Tap the text** to open the note in Obsidian
- **Hold it** to move it to tomorrow, to the weekend or to next week, or to set its priority

## Three steps

1. [Install PhoneBox and Dekko](/#install) and connect the phone. [An iPhone](/guides/old-iphone/) or an Android phone will do
2. On Dekko’s settings page, turn on *Tasks page* and choose *My notes*. Dekko offers the vaults that Obsidian knows
3. Press *Apply*

In the settings file it is one line: `"tasks": { "enabled": true, "from": "notes", "notes": "~/Notes" }`.

## What it reads

A task is a line with an empty box. The rest is optional, and works as in the [Tasks plugin](https://publish.obsidian.md/tasks/) or with [Dataview’s](https://blacksmithgu.github.io/obsidian-dataview/annotation/metadata-tasks/) fields. You need neither of them.

| In the note | On the phone |
|---|---|
| `- [ ] Water the plants` | A task without a date |
| `📅 2026-12-25` or `[due:: 2026-12-25]` | Due on that day |
| `⏳ 2026-12-23` | Planned for that day, and not late before it is due |
| `🛫 2027-01-02` | Hidden until then |
| `⏫` `🔼` or `[priority:: high]` | Its priority |
| `🔁 every week` | Repeats |
| `#garden` at the end | A tag |

A task without a date in a daily note, such as `2026-12-25.md`, is for that day. What you left open in the daily notes of the last week shows as late. Older ones stay quiet.

If the Tasks plugin has a global filter, such as `#task`, Dekko keeps to it. It passes over your templates, the files Obsidian leaves out, and hidden folders.

## What it writes

One line, the one you tapped. A tick makes `- [ ]` into `- [x]`, with `✅` and the day if your vault does that. A repeating task gets its next line, as the plugin would write it.

If you have changed the line in the meantime, nothing happens, and the phone shows the new one. If a repeat rule is too clever for it, such as *every month on the second Friday*, it leaves that task for Obsidian to tick.

## Without Obsidian

Any Markdown file will do, from any editor. So will a [todo.txt](https://github.com/todotxt/todo.txt), with its `(A)`, `+project`, `@place` and `due:`. Point Dekko at the file instead of a folder.

Not yet: Logseq and Org mode, which write a task as `TODO` and not as a box.

## What stays at home

Everything. Dekko reads the files where they are and asks nobody. The phone gets the texts of up to sixty tasks a list, and never the path of a note.

If your notes are in Documents or in iCloud Drive, a Mac asks first whether Python may read them, and perhaps once more for PhoneBox at the first tick. A vault in iCloud works as long as its files are on the Mac.
