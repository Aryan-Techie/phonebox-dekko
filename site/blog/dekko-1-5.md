title: Dekko 1.5: tasks from your own notes
heading: Tick a box in your notes from the phone
tab: Dekko 1.5: Obsidian, Markdown and todo.txt tasks on an old phone
description: The Tasks page of Dekko no longer needs an account. It reads the open tasks of an Obsidian vault, a Markdown file or a todo.txt, and a tap on the phone ticks the line in the note.
short: Obsidian, any Markdown file or a todo.txt, with no account and no network.
answer: Until now the Tasks page wanted a Todoist account. From today it also reads the boxes in your own notes: an Obsidian vault, a Markdown file or a todo.txt. Tick one on the phone, and it is ticked in the file.
date: 2026-12-25
order: 5
shows: tasks
next: dekko-1-4 made-of-phones ninety-one-phones
---
![A tap on the circle of a task on the phone, and in the note behind it the box is ticked](loop-notes.webp "The wait is cut short here. In truth the tick waits six seconds, so that you can take it back")

## Why

A task list that wants an account is a strange thing to put on a phone that has just been freed from all of its accounts.

Many people already have a list, and it is a file. It says `- [ ] Water the plants`, it is in a folder of notes, and it will still open in twenty years. So that is what Dekko reads now.

## What it does

Choose *My notes* on the settings page. If you use Obsidian, your vault is already filled in.

The phone then shows what is for today, from all of your notes, and beside it what has no date. Dates, priorities and repeats work as in Obsidian’s Tasks plugin. You need no plugin, though: a plain line with a box is enough. [All it reads and writes](/guides/obsidian/) is on a page of its own.

## Careful with your notes

A program that writes into somebody’s notes should be shy. So this one

- changes one line, the one you tapped
- does nothing if that line has changed since the phone got it
- keeps everything else as it was, down to the kind of line ends and the last empty space
- leaves a repeat rule alone when it is not sure what comes next

## Still there

Todoist works as before. Which other place should tasks come from? [Say so](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=idea.yml), and it goes [on the list](/roadmap/).

## Getting it

New here? [Here is how](/#install). Already have it:

```
dekko update
```

Everything that changed is [in the changelog](/news/).
