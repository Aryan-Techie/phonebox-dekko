# How it works

```
 phone                                   computer
┌───────────────────────┐   PhoneBox    ┌────────────────────────────────────────────┐
│ Dekko's pages         │   connection  │ PhoneBox agent (127.0.0.1:8765)            │
│ (Custom HTML widgets) │ ◄───────────► │   keeps the pages, shortcuts and rules     │
└───────────────────────┘               │      ▲ push values      │ starts            │
   "run dekko-open-mail"                │      │                  ▼                   │
   "run dekko-volume 40"                │ watcher, tasks,     dekko-mac open mail     │
                                        │ meetings            dekko-mac volume 40     │
                                        └────────────────────────────────────────────┘
```

On Linux `dekko-mac` is `dekko-linux`, and on Windows `pythonw -m dekko_helper`, with the same words.

Dekko adds no connection of its own. Values go **to** the phone through PhoneBox's push API under keys that start with `dekko-`. Taps come **back** as PhoneBox shortcuts.

## The rule about the phone

The phone sends the id of a shortcut and at most one number. Never a command, a path or a link. What `open mail` opens or what `open publish` runs is looked up in the config on the computer; what task 48213 is, in a file there. Someone with your phone can do what its buttons do, and no more. PhoneBox's own settings do not contain your sites' addresses or your commands either.

## Parts

| | |
|---|---|
| `pages/` | The seven pages. `shared/` is what they have in common |
| `src/dekko/pages.py` | Puts the files of a page together, in order. No bundler, no framework |
| `src/dekko/config.py` | Reads and checks `config.json` |
| `src/dekko/settings.py` | What Dekko adds to PhoneBox's settings. Plain functions from old settings to new ones |
| `src/dekko/installer.py` | Install, status, uninstall |
| `src/dekko/updates.py`, `signature.py` | New versions, and the way back. The proof that a release is Dekko's |
| `src/dekko/pair.py` | `./dekko pair`: turns on PhoneBox's panel for browsers, after asking, and shows the address, the QR code and the code |
| `src/dekko/dashboard.py`, `dashboard/` | `./dekko settings`: a small server for this computer only, and its page. The preview is the demo with your settings |
| `src/dekko/computer.py`, `mac.py`, `linux.py`, `windows.py` | What is different between them: which tools, how they are built and started. All have the same functions |
| `src/dekko/tasks.py`, `notes.py` | Tasks from Todoist, or from Markdown and `todo.txt` files. They run on the computer by themselves, so they import nothing else of Dekko. Taps on reminders are handed on to `mac/reminders` |
| `src/dekko/window.py` | The small window that asks for a new name |
| `src/dekko/stopwatch.py` | The stopwatch: what counts, the file with the times, and a look every ten seconds whether the computer is locked. On its own as well, with a little help from `tasks.py` |
| `mac/helper/` | `dekko-mac`: what taps do, and the watcher |
| `helper/dekko_helper/` | The same in Python, with calendars and the desktop's colours. What Linux and Windows share is in the folder itself, the rest in `linux/` and `windows/` |
| `install.sh`, `install.ps1` | Get Dekko, on Windows with a Python of its own |
| `mac/meetings/`, `mac/reminders/`, `mac/recorder/` | Three small apps, because macOS gives access to calendars, reminders and the screen to apps by name |
| `demo/` | The pages with an invented computer |
| `docs/schemas/`, `examples/` | For editors, scripts and agents. `test_agents.py` holds them to what `config.py` says |

## Pages

PhoneBox shows a Custom HTML widget in a frame with `sandbox="allow-scripts"`: no cookies, no storage, no secure context, and only the bridge `window.phonebox` to the outside. State that has to survive a reload is therefore kept as a push value on the computer.

PhoneBox keeps the page on screen and its neighbours alive. So:

- **A page that cannot be seen stops its timers.** `whileVisible()` in `base.js` is the only way to start a repeating one.
- **A page can start without a size.** Its frame may get one only later, and without a `resize` event. Sizes belong in CSS; a script measures when something is shown or touched, not when it starts.
- **Old news is not news.** A page that comes back gets all values again. `onPush(key, fn)` tells `fn` whether a value is *fresh*, under ten seconds old. Popups and hotkeys act on fresh ones only.
- **Controls and Standby** are frames inside every page, since PhoneBox only knows left and right. `shared/inside.js` hands them the same bridge and tells each one with a real `true` or `false` whether it is on screen, and `shared/layers.js` moves them with the finger. Shortcuts builds them at once, because it shows Standby when the computer locks; the others when somebody looks at them.
- **Who gets the finger** is decided in `shared/swipe.js`. A list that can scroll, or did a moment ago, keeps it, and so does anything with `data-drag`. A page can say that it has the finger (`own.busy`) or take every pull downward (`own.pull`), as Tasks does to refresh. Then it has no Controls above it, except by hotkey.
- **The way back.** Pages cannot see each other. Once a hotkey was used, the page on screen says so (`dekko-shown`), and the computer keeps it in `dekko-page`. So a second press of the same key can go back, and `dekko-mac page` asks PhoneBox to turn the page only when none of Dekko's is on screen to do it. PhoneBox tells a page nothing more once it is far away, so one that left may not know which came: that it left counts only while it is still the one noted. It also asks the computer only once a second, so quick presses come in together: the page that was on screen at the first one takes them all.
- **The other half of a tablet** is made the same way: `shared/beside.js` puts Tasks, Music, Agents or Standby in a frame beside Shortcuts, and Tasks beside Music. A phone builds none of these frames.
- **The island** at the upper edge is `shared/island.js`: it holds the song, and `live.js` and `ticker.js` put the light and the time into it. A tap on the song runs `dekko-play-here`, not `dekko-play`: the helper then knows that this music was set going to stay on the page, and says `false` for `dekko-open-music`, which is what PhoneBox's rule for Music listens to. After ten quiet seconds it forgets that.
- **Colours** are CSS variables. `theme.js` sets them from a theme's background, foreground and accents and mixes the shades between, so a page names a role (`--card`, `--text-2`) and never a colour.
- **The wallpaper** is one still picture behind the page, never blurred live. `theme.js` looks at it in 24 by 12 spots and lets as much of it through as leaves every word a contrast of 4.5 to 1, or nine tenths of what the theme itself has if that is less. Cards let a third of it through; what has to cover something uses `--solid`.
- **PhoneBox's own picture** (`"wallpaper": "phonebox"`) never passes through Dekko. PhoneBox draws it behind the widget, and the page only stops painting its background and lays a veil over the picture. No page is told which picture it is, so the veil is as strong as the worst one needs: `settings.behind` names the darkest and the brightest grey that PhoneBox's 45 % of black leaves. Pages inside a page have no veil of their own. Only the preview in `dekko settings` fetches the picture.

## Values

| Key | |
|---|---|
| `dekko-running` | Ids of open apps and sites: `["mail", "docs"]` |
| `dekko-outputs` | `[{ n, name, kind, on }]` |
| `dekko-locked`, `dekko-open-music` | `true` or `false`. Two PhoneBox rules turn the page on them |
| `dekko-music`, `dekko-paused` | Whether music plays, and since when it is paused, in ms. `0` while it plays, and for a video |
| `dekko-here` | When the island was tapped last, in ms. For the helper, not for the pages |
| `dekko-cover` | The cover as a square JPEG in a data address, below PhoneBox's 64 KB limit |
| `dekko-tasks` | `{ today: [...], inbox: [...] }`, with Todoist also `projects` to choose from, and `project` if one is shown instead of the inbox |
| `dekko-tasks-split` | What Today gets of the page, in percent: 28 to 72. Nothing is there until somebody moved the bar |
| `dekko-stopwatch` | `{ state, name, task, since, before, length, asked, choice, timed, custom, times, own, asking, rest, day, days, names, undo, sound, line, tasks, inbox }`: what runs, for which task, since when, how long before that and, for a timer, how long it is meant to be; what *Start* begins, the time on the last tile, the user's own names, whether a window for a new one is open, and the time each name had last; until when a break is; what was set on the phone; and the minutes of the last seven days. The phone counts on from there by itself. Then what the page draws of the past: `parts` and `sessions` of those days, `last`, `weeks`, `year`, `goal`, `facts` and `yearFacts` |
| `dekko-meetings` | `{ calendars: [...], events: [...] }` |
| `dekko-live` | `{ microphone: ["zoom.us"], camera, muted, canMute }`: what is in use |
| `dekko-away`, `dekko-dark` | `true` when nobody has been there for a while. Two more rules: Standby, and PhoneBox's night screen |
| `dekko-dnd`, `dekko-recording`, `dekko-lyrics` | How these three are |
| `dekko-ran` | `{ id, ok }`: a command has ended |
| `dekko-theme` | The desktop's colours, on Windows and Linux |
| `dekko-wallpaper` | The desktop's wallpaper, on Linux and Windows: at most 1280 pixels wide, under 64 KB. On Linux `backdrop.py` knows where each desktop keeps it, and asks again only when a file with its settings has changed |
| `dekko-notify` | A [popup](CONFIGURATION.md#your-own-popups). One with a notification of another app is deleted right after it was sent |
| `dekko-go` | `{ to }`: a page, `next` or `previous`. With `turn` PhoneBox turns the page, because none of Dekko's was on screen |
| `dekko-page` | The page before times ten plus the page on screen, counted from 1 in the order of the pages. 0 is one that is not Dekko's |

Song, volume, battery and load come from PhoneBox itself, and so do AI sessions (`work`) and limits (`quotas`).

## Commands

PhoneBox ends whatever it started after 20 seconds. So a tap starts a second helper in a session of its own, which runs the command, waits, and pushes `dekko-ran`. It holds a lock on `state/run-<id>.lock` for as long; whether a command runs is whether somebody holds that lock, and the lock is gone when its holder is, whatever happened. On Linux each app and command gets a systemd scope, so that nothing ends together with PhoneBox. On Windows a command and all it starts are in a job object with a name: whether it runs is whether that job has a process in it, and a hold asks its windows to close and then ends the job.

## The window of an AI session

The phone sends the number of a session's process, and the helper takes only one that PhoneBox lists at that moment. It goes from that process to the one that started it, and on, until one of them has a window. tmux and herdr keep sessions in a server that belongs to no window, but leave a pane's number in the environment of what runs in it. So the helper asks them to show that pane, and goes on from the program that shows it. VS Code and the editors made from it have all windows in one program. On a Mac the helper reads which folders they show, from the editor's `storage.json`, and has the editor open the one the session works in: that window comes to the front, and no new one opens, because only folders with a window are taken. On Windows and Linux the folder's name in a window's title decides. On Windows it stops at the Explorer, which starts most programs and shows none of them.

## The branch of a session

PhoneBox gives only the last part of a session's folder. So the helper asks the system in which folder the session's process works, and goes up from there to the first `.git`. In a worktree that is a file which says where the rest is: from there it gets the name of the repository all worktrees share, and each one's own branch. It reads the files itself (`Checkouts.swift`, `checkouts.py`), because starting `git` for each session every few seconds would cost more, and Git can run programs a repository names. It is pushed as `checkouts`, by the number of the process, and only while the Agents page is on.

## The watcher

On a Mac it waits for macOS to say that an app opened, the lock changed or a sound device came. Only a few things have to be asked for: tabs every 4 s and only while that browser is in front, the song from PhoneBox and the microphone and camera every 2 s. With nobody at the Mac and the phone for two minutes it slows down to one look every 10 s. With no phone connected it only asks for the phone, every 10 s, on every system, and neither Todoist nor your calendars are read.

On Linux it listens to the window manager (Hyprland's, Sway's or niri's socket, an X server, or KDE and GNOME, see below) and the sound server, and every 2 s asks PhoneBox for the song and looks whether the screen is locked and the camera is open. Whether notifications are silent it asks the desktop every 6 s: none of them announces that in the same way. The kernel says when a file of the theme changes (`folders.py`), so the phone has the new colours before the desktop has finished its own change. The sound server says when an app starts to record, and the desktop itself says when nobody has touched it for a while (`idle.py`, a few lines of Wayland, a question to GNOME, or an alarm on the clock of an X server). On a laptop with Omarchy that takes 0.4 % of one processor core and 27 MB of memory.

KDE's window manager answers no questions about windows, but it runs small scripts, and those see and do everything. So Dekko hands it one over the desktop's message bus (`bus.py`, D-Bus as far as it is needed here), and the script calls Dekko back with the list. A tap loads a script, waits for the list and takes the script out again, in about 20 ms. For the watcher one stays, and speaks when a window comes, goes or gets the keyboard. When nobody has answered it six times, it stops listening by itself, so that nothing goes on running after Dekko has left.

GNOME neither answers nor takes scripts. Its extension Window Calls gives the list and shows or closes a window, over the same bus. When something changed, GNOME itself announces it to everybody, without saying what, and then Dekko asks for the list. Two things to know: the overview has to go before a window is shown, or the keyboard returns to whoever had it before, and while the screen is locked GNOME puts all extensions away, so until then the last list counts.

Where an X server keeps the windows (Cinnamon, MATE, Xfce, LXQt and many more), window managers write down there what is open, and do what a panel asks for. `x11.py` speaks just enough of X11 for that: a tap asks for all windows at once and has them in less than a millisecond, and the watcher is told when the list changes. Three things to know: X11 has two names for a window where Wayland has one, and a browser writes a website into the first of them; Xfce leaves its first window out of the list that has the order until there is a second one; and on Wayland there is an X server too, for old programs, which knows nothing of the others, so Dekko does not ask it. Cinnamon, MATE and Xfce tell only their own screen saver that they are locked, so it is asked, over the message bus.

Whatever is asked, over the network or on the computer itself, has a deadline for the whole answer and a largest size: `Agent.load` in Swift, `whole` in Python. A timeout alone is not enough, because it starts anew with every byte that comes.

On Windows it is told when another window comes to the front, when the screens go off, and when Windows writes down that an app took the microphone or camera or that a sound output came. Every 2 s it asks PhoneBox for the song, and Windows whether the screen is locked, whether it is light or dark and how long nobody has touched the computer. There are no libraries for this: `api.py` calls Windows and its COM objects through Python's `ctypes`. Windows has nothing without an administrator that starts a program again when it fails, so `keeper.py` does; it starts at sign-in.

## The stopwatch

The computer keeps the time and the phone only shows it. So nothing is lost when the phone reloads, sleeps or is not there at all. A tap starts `stopwatch.py` for a moment, which changes `state/stopwatch.json`, writes finished sessions into the file with the times, and pushes `dekko-stopwatch`. The same program runs as a service and looks every ten seconds, but only while something runs.

A timer is a session with a `length`. It is at zero when it is, to the second, however late somebody looks: the service sleeps until then instead of its ten seconds, and the phone knows the moment as well and turns green by its own clock. After that nothing counts until somebody says *Go on*.

A tap says two things at once where it has to, a task and its minutes, in one number: PhoneBox passes on only one. 5045 is task 5 for 45 minutes. So the phone sends what it shows, and not what the computer may have changed in the meantime.

The name can come later. As long as something runs it is a word in `state/stopwatch.json`. After *Finish* the last lines of the file are taken out and written again with it, if they are still the last ones; otherwise nothing is touched.

A new name is not typed on the phone, which sends ids and numbers and nothing else. The tap starts `stopwatch.py`, which notes that it asks and starts itself once more for the window (`window.py`): PhoneBox waits for a program it starts, and nobody types that fast. The window belongs to the system, so there is nothing to install. It looks five times a second whether the phone has taken the question back. When it closes, the name goes into the config, and the session it was asked for gets it, if that is still there.

What is set on the phone goes into the user's own `config.json` and into the installed copy, so that `dekko settings` shows the same and an update does not take it back.

The statistics are made anew from the file each time, and the phone gets only sums. A name is a number in them, its place among the eight with the most time, so that it has the same colour in every picture; all others are the ninth.

The rules are plain functions that get the time and know no files, so the tests can let a night pass in a moment. That the computer slept is seen without asking the system for its events: every system has a clock that stands still while it does, and the service compares it with the time of day. A service that was stopped or updated in between has therefore missed nothing.

Whether somebody is there is asked where the answer is sure: on a Mac and on Windows the system, on Linux first Hyprland and the desktop's own word for it (`linux/idle.py`), then logind. Omarchy's lock is a part of its own shell, and logind never hears of that one.

PhoneBox turns to its first page after 90 seconds without a touch. So that a running time stays on the phone, the page sends what PhoneBox's bridge sends for a touch, every five seconds and only while a session is open. PhoneBox counts it only from the page on the screen.

## Notifications of other apps

On Linux an app calls `Notify` on the desktop's message bus, and on GNOME one made with GTK calls `AddNotification` instead. The bus lets a program of the same user listen (`BecomeMonitor`), on a connection that may never say anything itself (`Monitor` in `bus.py`). So the program that shows notifications stays what it is, and nothing is asked in between. On Windows `UserNotificationListener` lists those that are there, and what was not there two seconds ago is new; it would say so by itself only to programs with a package. `notices.py` decides which ones the phone gets and how much of them.

A popup calls the app by a number, a checksum of its id: the name of its `.desktop` file, or Windows' id of an app. *Open* sends it back, and the helper goes through the apps on the computer until one has that number. It has to be one the phone may hear from. So nothing is written down to know it again. A notification can say anything about where it is from, also one that comes out of a sandbox: what it says is looked up among the apps that are there, and is never taken for a path. Apps made with GTK give no name, only that id. They get the name the computer has for them, in its language.

## Recording the screen

The recorder is a program of its own on every system: a small app on the Mac, `gpu-screen-recorder` or `wf-recorder` on Linux, and `recorder.py` on Windows. A tap starts it, the next one tells it to finish its file. If it ends by itself the watcher notices, and taking Dekko away ends and saves a recording first.

On Windows `recorder.py` takes pictures from `Windows.Graphics.Capture`, the sound of the loudspeakers and the microphone from WASAPI, and gives both to Media Foundation, which writes H.264 and AAC with the graphics card's encoder if there is one. Three things keep sound and picture together, and each was found by measuring: the encoder gets a picture for every thirtieth of a second, also when nothing moved, because it fills holes one picture late; it is told not to reorder pictures, because the file would start a tenth of a second late; and every piece of sound goes where its own clock says. A window that nobody sees waits for Windows to sign you out, so that the file is whole before it does.

## Installing

1. Read and check the config, PhoneBox's version, and what the computer has.
2. Build what changed, all compilers at once. On Windows and Linux there is nothing to build.
3. Build the pages, with icons read from the computer.
4. `GET /api/settings` with its version. Add Dekko's items or update them where they are; every other item, field and order stays, also a widget you put on one of Dekko's pages. Only ids that Dekko wrote down as its own are ever removed. Two things of yours are touched. With `--recommended`, which the settings page offers the first time, eight display settings get the values in `RECOMMENDED` (`settings.py`). And PhoneBox's own grid of shortcuts shows every shortcut there is unless it is told which, and would fill with Dekko's. It is told to keep showing yours; those you make later join at the next `install`. Uninstalling undoes both, except where you changed something since.
5. Save the old settings to `~/.config/dekko/backups` (the last ten are kept).
6. `PUT /api/settings` with the same version. If the settings changed since step 4, PhoneBox refuses and nothing is saved.
7. Start the LaunchAgents, the systemd user services, or on Windows the keeper.

A second run finds nothing to change and saves nothing. A page you switched off in PhoneBox stays off.

## Updating

Git, Homebrew and the Windows installer each keep and replace a folder in their own way. `updates.py` does what is the same for all: it reads the signed `release.json`, shows what is new, asks, lets the way in question bring exactly that version, and runs the new version's `install`. If that fails, it brings the old one back the same way. It starts nothing in the background, and the phone takes no part in it: its pages come from the computer with step 6 above. [UPDATING.md](UPDATING.md) is what users read, [RELEASING.md](RELEASING.md) how a release is made.
