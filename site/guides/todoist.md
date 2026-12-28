title: How to keep your Todoist tasks in sight on your desk
heading: Todoist, always in sight
tab: A desk display for Todoist: four ways, from free to 139 dollars
description: A widget on an old phone, DAKboard, a TRMNL screen or a panel that follows your computer. What each one costs, which of them can tick a task off, and how to set it up. Checked in December 2026.
short: Four ways to put today’s tasks beside your keyboard, and which of them let you tick one off.
answer: The simplest way costs nothing: put Todoist’s own widget on the old phone in your drawer and keep its screen on. If the phone should do more than show a list, use a panel that also has your apps, your music and a clock. An e-ink screen is the calmest one, but it only shows.
date: 2026-12-26
order: 8
shows: tasks
next: reminders obsidian next-meeting
---
## Four ways

| | Costs | Ticks a task off | What it is |
|---|---|---|---|
| [Todoist’s widget](https://www.todoist.com/help/todoist/features/use-a-todoist-widget-on-your-android-device-632pZA) | Nothing | Yes | The list, on the home screen of an old phone |
| [DAKboard](https://dakboard.com/pricing) | From 5 dollars a month | Not that we could find | A wall calendar in a browser, with a block for tasks |
| [TRMNL](https://trmnl.com/integrations/todoist) | 139 dollars once | Not that we could find | An e-ink screen with a list and its dates |
| [Dekko](/), with PhoneBox | Nothing | Yes | A panel on an old phone, with apps, music and a clock beside the tasks |

## With nothing but the old phone

1. Install Todoist on it and sign in
2. Hold an empty place on the home screen, choose *Widgets*, then Todoist’s task list, and pull it to the full size
3. Keep the screen on. Android has *Stay awake* for that in its [developer options](https://developer.android.com/studio/debug/dev-options). It works while the phone charges

A tap on the circle completes a task, except in the widget’s compact form. On an iPhone or iPad this [needs iOS 17](https://www.todoist.com/help/todoist/features/use-a-todoist-widget-on-an-apple-device-ptRdme).

This is a good answer if a list is all you want. Think of the screen, though: a widget stands still, and a picture that stands still for months [can burn in](/guides/burn-in/).

## With a panel that knows your computer

Dekko shows two lists. On the left is what is due today, and above it what is late. On the right is your Inbox, or one of your projects. Hold the bar between them, then drag, if one needs more room. Each task has the colour of its project, its labels, its priority and a sign if it repeats.

- **Tap the circle** to complete it. You have six seconds to change your mind
- **Tap the text** to open it in Todoist on the computer
- **Hold it** to move it to tomorrow, to the weekend or to next week, or to change its priority
- **Tap *Inbox*** to put one of your projects there, with its sections as headings
- **Pull a list down** until the phone buzzes, and it asks Todoist again

![A tap on Inbox opens a list of projects. Spring exhibition is chosen, and its tasks stand beside Today](loop-projects.webp "Tap Inbox, choose a project")

Swipe, and the same phone shows your apps or [the song with its lyrics](/guides/now-playing/). Lock the computer, and it is a clock.

## Three steps

1. [Install PhoneBox and Dekko](/#install) and connect the phone. Android 5 or later will do, or an [old iPhone](/guides/old-iphone/) with iOS 15.4 or later
2. On Dekko’s settings page, turn on *Tasks page* and choose *Todoist*. It asks for a token, which Todoist has under *Settings*, *Integrations*, *Developer*. Paste it and press *Save*
3. Press *Apply*

The token is a key to your whole Todoist account, so treat it like a password. Dekko keeps it in a file that only you can read, on the computer. The phone never gets it.

## How fast it is

Dekko asks Todoist every 30 seconds, and every two minutes while nobody is at the computer. What you add on your other phone is on the desk half a minute later. A tick on the desk is sent when the six seconds are over.

## What it cannot do

It does not add tasks, and it shows no other views: no filters of your own, no boards, no upcoming week. For those, a tap opens Todoist on the computer.

And an honest word: we test this against a stand-in for Todoist, not with a real account. If something looks odd with yours, [tell us](https://github.com/Aryan-Techie/phonebox-dekko/issues).

## If you do not use Todoist

The same page reads [Apple’s Reminders](/guides/reminders/), [Obsidian](/guides/obsidian/), a Markdown file or a `todo.txt`. Those need no account and ask nobody.
