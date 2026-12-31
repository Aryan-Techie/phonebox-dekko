# Privacy

Dekko has no server, no account and no statistics. It runs on your computer and your phone.

## Everything that leaves them

| Who asks | Where | What is sent | When | Off with |
|---|---|---|---|---|
| Phone | `lrclib.net` | Artist, title and length of the song | Once per song, **only while the lyrics are open** | `music.lyrics: false`. This is the only one that is on from the start |
| Computer | `api.todoist.com` | Your token, and the changes you make on the phone | Every 30 s, every 2 min while nobody is at the computer | `tasks.enabled: false` (default), or `tasks.from: "notes"` or `"reminders"`, which ask nobody |
| Computer | `itunes.apple.com` | Artist, title and your country code | Once per song | `music.coverSearch: null` (default) |
| Computer, on Windows and Linux | The calendars you added in PhoneBox | What PhoneBox sends as well: their address | Every 15 min, to find the links to video calls | `meetings.enabled: false` (default) |
| Computer | `github.com` | That it is Dekko who asks. Nothing about you, and not which version you have | When you run `dekko update` or press *Look for a newer one*. With `updates.check` on, also when the settings page opens, once a day at most. If Dekko came with Homebrew, `brew` asks there as well when you update | `updates.check: false` (default) |
| Computer | `raw.githubusercontent.com` | Nothing about you | When you install Dekko with the one line for a terminal or PowerShell: the script comes from there, and it then loads Dekko from `github.com` | Installing with Homebrew or git |
| Computer, on Windows | `python.org` | Nothing about you | When you install Dekko, and at an update that brings a newer Python | |
| Phone | `*.mzstatic.com` (Apple) | Loads the cover found there | Once per song | the same setting |
| Phone | `fonts.googleapis.com`, `fonts.gstatic.com` | Loads the font you named | When a page loads | `font: null` (default) |

As with any request, the other side also sees your internet address.

Apps, sites and meeting links you tap open on the computer as if you had clicked them there. A command of yours does whatever it does in the terminal.

PhoneBox makes requests of its own, such as the weather from Open-Meteo for the place you set. Its [privacy page](https://github.com/ersinkoc/phonebox/blob/main/PRIVACY.md) lists them.

## What is kept, and where

On Windows `~/.config/dekko` is `%APPDATA%\Dekko`, and `~/.local/share/dekko` is `%LOCALAPPDATA%\Dekko\data`. Both are in your own profile, which only you and an administrator can read.

| | |
|---|---|
| `~/.config/dekko/config.json` | Your settings |
| `~/.config/dekko/config.before.json` | The version before the last change made with `./dekko settings` |
| `~/.config/dekko/icons/` | Icons you put there, and in `chosen/` those you picked on the settings page |
| `~/.config/dekko/todoist-token` | Your token. Readable only by you |
| `~/.config/dekko/stopwatch.csv` | If you use the stopwatch: when you worked, how long and on what. Readable only by you. Uninstalling leaves it there |
| `~/.config/dekko/backups/` | PhoneBox's settings before each change, the last ten. PhoneBox leaves its keys and tokens out of what it hands over. Addresses of your calendars and feeds and the commands of your shortcuts are in there, so do not share these files. Readable only by you |
| `~/.local/share/dekko/` | The programs, what the last look for a new version found, on Windows and with Homebrew the version before the last update, a checked copy of your settings, which number stands for which task and meeting link, what each of your commands printed the last time, and logs of what went wrong |
| `~/Library/Caches/dekko/`, on Linux `~/.cache/dekko/`, on Windows `%LOCALAPPDATA%\Dekko\cache` | The programs again, built for a dry run or for the icons on the settings page |

PhoneBox itself keeps the last values it was given, in `data.json` beside its own config: titles of tasks and meetings, names of open apps, the cover. Switching a part off and installing again deletes its values; uninstalling deletes all of Dekko's.

The logs hold error texts. They do not record what you opened, played or typed.

## What the phone gets

- **Shortcuts:** their names and icons, and which are running
- **Tasks:** title, the first line of the description, project, labels, date and how it repeats. A link you typed into a task is part of that text. From Todoist: also the names and colours of your projects, to choose from, and of the sections of the one that is shown. If they come from your notes: also the name of the note and of the folder, but not where they are. From Reminders: the name and colour of the list
- **Stopwatch:** what runs and since when. Your own names. A new one is typed on the computer, never on the phone. Of the last seven days, when you worked and on what: the eight names or tasks with the most time. The minutes you gave each of the last sixty names or tasks. Of the last 53 weeks, the minutes of each day, your longest run of days, the longest time without a break, and the three hours in which you get most done
- **Meetings:** title, times, the name and colour of the calendar or group, and in the popup the place
- **Notifications of your apps,** on Windows and Linux and only if you turn them on: from the apps you chose, the name of the app, a number by which a tap can open it and, unless you want only that, the title and the text. Dekko writes them down nowhere, and takes each one back from PhoneBox as soon as the phone has it. PhoneBox saves its last values every few seconds: if that falls into the same moment, the text is in its `data.json` until it saves again, about two seconds later
- **Microphone and camera:** whether one is in use, and the name of the app that listens. Never what is said or seen: the light does not open them. The one part that can is the screen recorder, which is off until you turn it on and records only after a tap on *Record*
- **AI sessions and limits:** PhoneBox finds them on the computer and gives them to every page, whether Dekko's Agents page is on or not: the name and folder of the project, the agent and its model, what it does or waits for, and how much of your limits is used. If the Agents page is on, Dekko adds the name of the repository, the branch and the folder, such as `~/code/garden`; `agents.branch: "never"` leaves them out. PhoneBox asks Claude, Codex and other providers for the limits, with the sign-in you have on the computer
- **What an agent asks,** only if you switch on [*Allow or deny*](CONFIGURATION.md#allow-or-deny-on-the-phone): the project and its folder, the tool, and the whole command or the file it is about. PhoneBox shows that and takes the answer. None of it goes through Dekko
- **The rest:** sound outputs, the song and its cover, your theme, your wallpaper, on Linux unless you chose something else for [behind the pages](CONFIGURATION.md#a-picture-behind-the-pages) and on Windows if you chose it there, how a command ended, and PhoneBox's own readings

It does not get the addresses of your shortcuts, your commands, the links your meetings are joined with, Todoist ids, the paths of your notes, or any token.

Whoever can see the phone can read what is on it. Standby stays readable while the computer is locked: that is its purpose. If your meetings should not show then, leave `meetings` off or set `standby.onLock` to `false`.

## What Dekko can do on your computer

Only what its buttons do, and that includes the commands you gave it: someone who can touch the phone can start them, as they can start your apps. The phone cannot change them. Any program that runs as you could already do the same.

With *Allow or deny* switched on, whoever can touch the phone can also allow what Claude Code or Codex wants to run. Leave it off if the phone lies where others get to it.

When you tap an AI session, the helper looks which programs started it, to find its window. If it runs in tmux or herdr, it reads from the session's environment which pane it is, and keeps none of it. If it runs in VS Code or an editor made from it, on a Mac, it reads which folders that editor has open, from the editor's own file, to choose the window. That goes nowhere either.

For the branch the helper reads two or three small files in the project's `.git` folder, `HEAD` above all. It does not run Git, and opens none of your code.

Dekko opens no port for others unless you ask it to. An iPhone or iPad can only come in over your network, so `./dekko pair` and *Add an iPhone or iPad* ask first, and then let PhoneBox answer there on port 8766. That turns on PhoneBox's Wi-Fi access together with its panel for browsers, also if your phone hangs on a cable. It is encrypted with a certificate PhoneBox made itself, and lets in only browsers you paired with a code that works once, for five minutes. Such a browser sees and can do what the phone can. PhoneBox lists them under *Settings > General > Wi-Fi & Tailscale*, where you can end each of them. Uninstalling Dekko closes the port again, unless it was open before.

`./dekko settings` serves its page to this computer only, on `127.0.0.1`, and ends about three minutes after you close it. Requests need a key that is made at each start and is part of the page's address, so other websites cannot use it. The page loads nothing from the internet. If you ask it to look for a newer version, the program behind it does that.

The permissions it asks for are in [SETUP.md](SETUP.md#3-permissions-on-a-mac).
