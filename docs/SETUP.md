# Setting up

## 1. PhoneBox

The settings page of Dekko leads you through this as well: `dekko settings` shows three steps as long as Dekko is not installed.

Install [PhoneBox](https://github.com/ersinkoc/phonebox) on the computer. On an Android phone, install its app as well and connect the two; its own pages should show there before you go on. On a cable, the phone asks whether this computer may use it, and PhoneBox asks on the computer whether the phone is yours (*Trust*). Until both have a yes, the phone says *PC not connected*. An iPhone, an iPad and everything else needs no app and [comes later](#an-iphone-an-ipad-or-anything-with-a-browser). Then:

- For Music on a Mac: `brew install nowplaying-cli`. Without it PhoneBox sees only the Music and Spotify apps.
- For Music on Linux: the package `playerctl`. On Windows nothing is needed.
- For the weather on Standby: set your place in PhoneBox's settings.
- PhoneBox installs its own new versions by itself, and Dekko works only with those it was tested with. To decide yourself when, turn that off in PhoneBox under *Settings > Updates*.

Two things about its Android app that are good to know:

- **The phone does not find the computer** after one of them changed to another Wi-Fi? Tap *Search this Wi-Fi* in the app. *Search automatically when the computer does not answer*, on the same screen, does it for you from then on. It is off at first, because some office networks do not like being searched.
- **Its own menu** opens with Android's Back button. Dekko hides the dots at the edge, which are the other way there.

## 2. Dekko

```sh
curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
```

[The script](../install.sh) puts Dekko in `~/.dekko`, makes a command `dekko` in `~/.local/bin`, and opens the settings page. Pick your apps and websites there and press *Apply*. If your shell does not find `dekko` afterwards, `~/.local/bin` is not on its path: use `~/.dekko/dekko`.

Or with [Homebrew](https://brew.sh), on a Mac or on Linux:

```sh
brew install aryan-techie/tap/dekko
dekko settings
```

On Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex
```

[That script](../install.ps1) puts Dekko in `%LOCALAPPDATA%\Dekko`, with a Python of its own from python.org, makes a command `dekko`, puts Dekko in the Start menu, and opens the settings page.

Or with git on a Mac or on Linux, which is the same without the command:

```sh
git clone https://github.com/Aryan-Techie/phonebox-dekko
cd phonebox-dekko
./dekko settings
```

The rest of these pages writes `./dekko`. With a script or Homebrew it is `dekko`. They also write `~/.config/dekko`, which on Windows is `%APPDATA%\Dekko`, and `~/.local/share/dekko`, which is `%LOCALAPPDATA%\Dekko\data`.

By hand it is `./dekko install`. The first run only makes `~/.config/dekko/config.json`. Put your own apps and sites in it ([every setting](CONFIGURATION.md)) and run `./dekko install --recommended`.

*Set PhoneBox's display to suit* on the page, or `--recommended` by hand, also sets the PhoneBox display settings Dekko looks best with: the black theme, a hidden page bar, pages that go round, full width beside the camera, Shortcuts as the home page, pixel shift against burn-in, and PhoneBox's own "session finished" message off, because Dekko shows one. Uninstalling puts your old values back. Leave it out to keep PhoneBox as it is.

Keep the folder, or what Homebrew installed: you need it to change, update or uninstall.

### What it needs

|  | Mac | Windows (new, [try it](QUESTIONS.md#known-limits)) | Linux |
|---|---|---|---|
| **Needs** | macOS 14 or later (15 for screen recording) and Apple's command line tools: `xcode-select --install` | Windows 11, or 10 from version 1809 on (1903 for screen recording). No administrator | systemd, Python 3.9 or later, and `pactl` |
| **For Music** | `brew install nowplaying-cli` | Nothing | `playerctl` |
| **Desktops** |  |  | All of it: Hyprland (so [Omarchy](https://omarchy.org) too), Sway, niri and i3, KDE Plasma 5.27 and 6, every desktop on X11, such as Linux Mint's Cinnamon, MATE and Xfce, and GNOME from 45 on [with an extension](#gnome). Others on Wayland open apps, but cannot say which are running |
| **Websites as shortcuts** | Safari, or a Chromium browser: Chrome, Brave, Edge, Helium, Vivaldi and others | A Chromium browser, such as Edge | A Chromium browser |

## An iPhone, an iPad, or anything with a browser

PhoneBox has an app for Android only. Everything else shows Dekko in its browser, over Wi-Fi: an iPhone, an iPad, an old laptop. Press *Add an iPhone or iPad* on the settings page, or run

```sh
./dekko pair
```

1. The first time it asks whether PhoneBox may answer in your network. Then PhoneBox listens on port 8766, encrypted, and lets in only what you pair with a code. It restarts once. If macOS asks whether it may accept connections, or Windows whether networks may access PhoneBox, allow it.
2. Point the camera of the device at the QR code. Both have to be in the same network.
3. The browser warns once, because PhoneBox made its certificate itself. In Safari it is *Show Details*, then *visit this website*; in Chrome *Advanced*, then *Proceed*. Dekko shows how the certificate's fingerprint has to start.
4. Type the code. It works once, for five minutes.

It needs iOS or iPadOS 15.4, which an iPhone 6s, the first iPhone SE and an iPad Air 2 can have, and everything newer. Then, on the device:

| So that | |
|---|---|
| it fills the screen | *Share > Add to Home Screen*, and open it from there. If that page stays empty, iOS did not keep the certificate; see Tailscale below |
| it stays on | *Settings > Display & Brightness > Auto-Lock > Never*, on a charger |
| nobody leaves it by accident | *Settings > Accessibility > Guided Access* |

One thing is missing in a browser: it does not buzz when you hold an icon.

**With Tailscale** the browser never warns, and the panel works away from home. With [Tailscale](https://tailscale.com) on both, and HTTPS certificates turned on for your tailnet, run this on the computer:

```sh
tailscale serve --bg --https=443 https+insecure://127.0.0.1:8766
```

Add the computer's name in your tailnet, such as `mac.example.ts.net`, in PhoneBox under *Settings > General > Wi-Fi & Tailscale > Extra names for the browser panel*, and open `https://mac.example.ts.net/panel/` on the device. It asks for a code of its own.

**To end it,** revoke the browser in the same place. Uninstalling Dekko closes the port again, unless it was open before.

## Upright or on its side

A browser follows the way you hold the device, and each page has a layout for both. PhoneBox's Android app stays on its side until you choose *Portrait* or *Follow the phone* in PhoneBox under *Settings > General > Display > Orientation*.

## 3. Permissions on a Mac

macOS asks the first time something needs one. If you said no by accident, change it in *System Settings > Privacy & Security*.

| macOS asks | For | Why |
|---|---|---|
| **PhoneBox** or **dekko-mac** wants to control your browser | Websites | To find a site's tab, show it, or close it; and to know which dots to light |
| **PhoneBox** wants to control System Events | Tapping an app that is in front | macOS lets only System Events hide another app |
| **PhoneBox** wants to control Finder | Holding the Finder icon | To close its windows |
| **Dekko Meetings** wants your calendars | Meetings | Reads the coming week. Never writes |
| **Dekko Reminders** wants your reminders | Tasks from Reminders | Reads those that are open. Changes only the one you tapped |
| **Dekko Recorder** wants to record the screen and use the microphone | Screen recording | The microphone is optional: `recorder.microphone` |

Rebuilt programs have to ask again. Dekko only rebuilds one when its source changed.

## 3. On Windows

Nothing else has to be installed, and nothing asks for an administrator. This is different from a Mac:

| | |
|---|---|
| **Websites** | open in a window of their own with a Chromium browser, such as Edge or Chrome. Firefox opens a tab, which Dekko cannot find again |
| **Holding an app** | asks its windows to close, as a click on their cross does. An app that then lives on beside the clock goes on running there |
| **Colours** | follow Windows' light or dark mode and your accent colour. A theme of your own goes before that |
| **Wallpaper** | goes behind the pages if you choose the theme *Desktop* and *My desktop's wallpaper* under *Behind the pages* |
| **Do Not Disturb** | is Windows 11's own switch. It has no public way in, so a future Windows may hide the button |
| **Screenshot** | opens the Snipping Tool |
| **Record** | takes the screen with the window in use, with the computer's sound and your voice, into an `.mp4` in *Videos*. Windows draws a yellow frame around that screen for as long; it is not in the film. Needs Windows 10 version 1903 or later |
| **Commands** | run in `cmd`, in your home folder. For PowerShell write `powershell -File script.ps1` |
| **Meetings** | come from the calendars you added in PhoneBox's settings |
| **Notes** | open in Obsidian if they are in a vault, else in your app for them, else in Notepad |
| **What starts with Windows** | shows Dekko's icon there, but the name *Python*: that is the program it runs in |

Only Apple's Reminders and Shortcuts are not there.

Windows' firewall asks once whether networks may access PhoneBox, when you add an iPhone or iPad. After a *Cancel* it never asks again: tick *PhoneBoxAgent* under *Windows Security > Firewall & network protection > Allow an app through firewall*.

**A screen goes black for a moment while PhoneBox runs?** Some NVIDIA drivers do that when PhoneBox asks the card for its load. Turn off *Read NVIDIA cards with nvidia-smi* in PhoneBox's settings.

## 3. Programs on Linux

Dekko runs as a systemd user service and uses what your desktop has. `./dekko install` says what is missing.

| For | One of these |
|---|---|
| Sound outputs, volume | `pactl` (`libpulse` on Arch, `pulseaudio-utils` elsewhere) |
| Music | `playerctl` |
| Sharp icons and covers | ImageMagick |
| Do Not Disturb | Omarchy, GNOME, KDE Plasma, Cinnamon, MATE and Xfce by themselves; else SwayNC, dunst or mako |
| Lock | Omarchy, GNOME, KDE and others by themselves; else hyprlock, swaylock, gtklock, waylock or i3lock |
| Screenshot | Omarchy, hyprshot, Spectacle, GNOME, MATE, Xfce, Flameshot, `grim` with `slurp`, or maim |
| Record | `gpu-screen-recorder` or `wf-recorder` |

**Which desktop?** Knowing which apps are open, and bringing one to the front, is different everywhere:

| | Opens apps | Dots, to the front, back again, close |
|---|---|---|
| Hyprland, and with it Omarchy | yes | yes |
| Sway | yes | yes |
| KDE Plasma 5.27 and 6 | yes | yes |
| niri | yes | yes |
| Cinnamon, MATE, Xfce, LXQt, Openbox, i3 and others on X11 | yes | yes |
| GNOME, from 45 on | yes | yes, [with its extension Window Calls](#gnome); on X11 without it |
| Others on Wayland | yes | no: they let no other program ask or do this |

### GNOME

On Wayland, which is what it usually runs on, GNOME tells other programs nothing about windows. Its extension [Window Calls](https://extensions.gnome.org/extension/4724/window-calls/) does, and Dekko uses that one. Install it on that page, or run this and say yes when GNOME asks:

```sh
gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Extensions.InstallRemoteExtension window-calls@domandoman.xyz
```

The dots appear within a minute, or at once after `./dekko install`. Before you say yes: with this extension every program you run can read the titles of your windows, move and close them. On X11 and on most other desktops that has always been so, and there Dekko needs no extension. Without the extension Dekko still opens your apps, plays your music and rests when you leave.

**Websites** open in a window of their own with a Chromium browser. Firefox opens a tab, which Dekko cannot find again.

## Tasks

From Todoist, from your own notes, or on a Mac from Apple's Reminders. The settings page asks which.

### Tasks from Todoist

1. Copy your token from Todoist: *Settings > Integrations > Developer*.
2. Run `./dekko token` and paste it. It is saved in `~/.config/dekko/todoist-token`, readable only by you.
3. Set `"tasks": { "enabled": true }` and run `./dekko install`.

Beside Today is your inbox. Tap its title and choose a project to have that there instead, with its sections as headings. It stays until you choose another one. Your computer remembers it, and Todoist hears nothing of it.

### Tasks from Apple's Reminders

```json
"tasks": { "enabled": true, "from": "reminders", "lists": ["Home", "Shopping"] }
```

Only on a Mac. Without `lists` it shows all of them. macOS asks once whether **Dekko Reminders** may use your reminders.

The page has what is due today or earlier on the left and what has no date on the right, with the colours of your lists. A tick completes the reminder, and one that repeats comes back on its next day. A hold moves it to another day at the same time, and its alarm moves along. Priorities 1, 2 and 3 are high, medium and low. A tap opens it in Reminders. Tags and subtasks are not shown: macOS tells no other app about them.

### Tasks from your notes

```json
"tasks": { "enabled": true, "from": "notes", "notes": "~/Notes" }
```

`notes` is a Markdown file, a `todo.txt`, or a folder. In a folder every `.md` file counts, and a file named `todo.txt`.

**What it reads.** In Markdown a task is a line with an empty box, `- [ ] Water the plants`, also in lists with numbers, in quotes and below other tasks. In a `todo.txt` it is every line. These are optional:

| | Obsidian's Tasks plugin | Dataview | todo.txt |
|---|---|---|---|
| Due | `📅 2026-12-25`, or the Kanban plugin's `@{2026-12-25}` | `[due:: 2026-12-25]` | `due:2026-12-25` |
| Planned | `⏳ 2026-12-25` | `[scheduled:: 2026-12-25]` | |
| Not before | `🛫 2026-12-25` | `[start:: 2026-12-25]` | `t:2026-12-25` |
| Priority 1, 2, 3 | `🔺` `⏫` `🔼` | `[priority:: highest]`, `high`, `medium` | `(A)` `(B)` `(C)` |
| Repeats | `🔁 every week` | `[repeat:: every week]` | `rec:1w`, or `rec:+1w` from the day it was due |

- A task without a date in a note that is named after a day, `2026-12-25.md`, is for that day. Those of the last seven days show until they are done.
- In an Obsidian vault Dekko keeps to the Tasks plugin's global filter, and passes over the folder of your templates and the files Obsidian leaves out. Lines in a block of code never count.

**What it writes.** Only the one line you tapped, and only if it still reads as it did on the phone. A tick makes `[x]` of the box and adds the day if the line has such marks or the vault uses the plugin. Of a repeating task it also writes the next one. It knows rules like `every 3 days`, `every weekday`, `every 2 weeks on Monday, Thursday`, `every month on the 1st`, `every month on the last`, `every year`, each with or without `when done`. With any other rule the tick comes back, and the task is yours to tick in the note.

**On a Mac,** if the notes are in Documents, on the Desktop or in iCloud Drive, macOS asks before a program may read them: for `python3`, and perhaps once more for PhoneBox at the first tick. Notes that are in iCloud only, and not on the Mac, are passed over.

## Stopwatch

Switch it on in `dekko settings`, under *Stopwatch*, or here:

```json
"stopwatch": { "enabled": true, "names": ["Writing", "Study"] }
```

Press *Start* when you sit down to work. Then the page has only the time, what it is for, *Pause* and *Finish*. On every other page the time hangs small at the upper edge, and a tap on it leads back. While nothing runs you see today's total and the last seven days. Tap that card, and it says where the time went. Tap one of the days there, and you see it from morning to night. The switch at the top, or a swipe, leads to twelve weeks and to the year, and the arrow back.

You can start it for nothing at all, for a name of your own, or for a task of today if the [Tasks page](#tasks) is on. New tasks go where yours are, not onto the phone. `names` holds up to fifty. Three of them stand below, the one from last time first, and three dots open the list of all.

**A new name** is typed on the computer. Tap *+ New* on the phone: below *Start* as long as there are few names, and at the end of the list behind the three dots. A small window asks what it is. Enter, and the time runs for it, on *Timer* with the green time. If something runs already, or has just ended, the name is for that. The window closes by itself after two minutes, or when you tap *Cancel* on the phone. The name goes into `names`, where `dekko settings` shows it too. To remove one, hold it on the phone. What you type stays on your computer, and the phone gets it like the other names.

The window is the system's own. On Linux it takes what the desktop has: `omarchy-menu-input` on Omarchy, `zenity`, or `kdialog` on KDE. Where there is none of them, the phone says so, and names are added in `dekko settings`.

**Without names and tasks:** switch off *Names and tasks* behind the three dots, or set `"line": false`. Then the page never asks what the time was for.

**Without Todoist** you miss nothing here: names of your own are enough, and tasks can also come from [Apple's Reminders](#tasks-from-apples-reminders) or from [a file with notes](#tasks-from-your-notes), both without an account.

**What it is for,** in one rule: a tap starts, and never asks first.

| You | Then |
|---|---|
| tap *Start* or a time | it runs, for nothing yet. At the top stands *What for?* with your tasks and names: tap one, or leave it |
| tap a task or a name | it runs for that. On *Timer* it takes the minutes that stand on it: those it had last, or the green time |
| hold a task or a name | you choose another time for it |
| tap the name while it runs | you can correct it. All of the session is then for the other one. If you turned to other work, press *Finish* and tap that |
| said nothing until the end | you are asked once. Without an answer the time is kept without a name |

**What counts.** The time from *Start* to *Finish*, without the pauses.

- **The computer is locked or sleeps:** it pauses by itself. If you are back within 30 minutes, it goes on by itself. If you come later, the session ended when you left.
- **You do not touch the computer:** it goes on, because reading on paper is work too. Only after three hours without a touch does it end, and then at the last touch.
- **You press *Start* or *Go on* on the phone while the computer is locked:** it runs until the next time you lock it.
- Less than a minute is not kept. After *Finish* there is *Undo* for a few seconds.

**The timer.** Tap *Timer*, then a time, and it runs. The one you used last is green, also for the key on the keyboard. The sixth tile is for any time from 1 to 240 minutes: drag the ruler, press *Start*, and that time stays on the tile until you hold it for another. A hold on any tile opens the ruler, too. A pause and a locked computer stop it, as they stop the stopwatch. *+5 min* makes it longer, as often as you like. At zero it stops, the computer plays a sound, and the phone says so in green on whatever page it is:

- ***Go on*** makes a stopwatch of it, which counts up from there.
- ***Break 5 min*** finishes, and counts five minutes down that are written nowhere. *Start* ends a break.
- ***25 again*** finishes, and starts the same once more.
- ***Done*** finishes. If nobody answers for half an hour, it finishes by itself.
- ***Tick the task off*** is there if it was one of your tasks. It goes to Todoist, Reminders or your notes after six seconds, in which a second tap takes it back.

The time after zero counts only if you tap *Go on*.

```json
"stopwatch": { "enabled": true, "lengths": [15, 25, 45, 60, 90], "goal": 4, "sound": true }
```

The goal, the sound, and whether tasks of today (`tasks`) and of the inbox (`inbox`) are in the line can also be set on the phone, behind the three dots; it writes them into this file. `lengths` are the times to choose from, one to six. `goal` is how many hours a day you want to reach: then there is a ring for today and a line over the bars. Without one there is neither. `sound: false` leaves out the sound, which is also not there while the computer is locked. On Linux it is the desktop's own, `complete.oga` of freedesktop, played with `pw-play` or `paplay`.

**Your week in numbers.** *+2h 20m* compares the last seven days with the seven before. The colours go by how much time a name got in those seven days, so they can change from week to week. The three facts beside the twelve weeks and the year come once fourteen days have something in them. With a goal, the longest run counts the days that reached it, without one the days with anything at all.

**What the phone shows.** As long as a session is open, the phone stays on this page. From other pages PhoneBox goes back to its first one after a while. Two things still come first:

- **At night,** from 00:30 to 07:30, PhoneBox puts its own dim clock over every page. The stopwatch counts on behind it, and a tap shows it. The hours are in PhoneBox's settings.
- **When music starts,** the phone goes to Music, with the small time on it. Not when you set it going with a tap on the song at the upper edge: then it stays where it is. If it should not, switch off *Open when music starts* in `dekko settings`.

**Where the times are.** In `~/.config/dekko/stopwatch.csv`, on Windows `%APPDATA%\Dekko\stopwatch.csv`, and nowhere else. Only you can read it. Each stretch without a pause is a line: from, to, minutes, name. A stretch over midnight has two. It is a plain CSV file, made for Excel, Numbers and LibreOffice. If Excel puts everything into the first column, as it does in countries that write 1,5 instead of 1.5, use *Data > From Text/CSV*. To take out a wrong line, use a text editor: Excel can write the dates in another way when it saves, and Dekko passes over lines it cannot read. Uninstalling leaves the file where it is.

**From the keyboard.** On a Mac, *Stopwatch: Start, Pause or Go On* is one of the [Raycast scripts](FEATURES.md#and-from-the-keyboard). On Linux, give this a key: `python3 ~/.local/share/dekko/lib/dekko_stopwatch.py toggle`.

## AI agents

Switch the page on in `dekko settings`, under *AI agents*, or with `"agents": { "enabled": true }`. There is nothing to connect: PhoneBox sees the sessions of Claude Code, Codex and others on your computer, and reads the limits of your accounts from where those programs keep them.

A tap on a session brings its window to the front. On a Mac, Terminal and iTerm are asked for the right tab as well, and macOS wants your permission for that once. With several windows of VS Code, Cursor and the like, it is the one with the folder the session works in. [What can be chosen](CONFIGURATION.md#ai-agents)

Under the same heading are two switches with which Claude Code and Codex [ask on the phone](CONFIGURATION.md#allow-or-deny-on-the-phone) whether they may run something.

## Meetings

Set `"meetings": { "enabled": true }` and run `./dekko install`. On a Mac it shows the calendars of the Calendar app; on Windows and Linux those you added in PhoneBox's settings. To choose or group them:

```json
"meetings": {
  "enabled": true,
  "calendars": [
    { "name": "Work", "include": ["Team", "Shifts"] },
    { "name": "Home", "include": ["Family"] }
  ]
}
```

`include` takes names of calendars, on a Mac also of whole accounts, as Calendar shows them. Each group is a card of its own on Standby; swipe between them.

## Do Not Disturb

On Windows 11 there is nothing to set up. On Linux neither, except with mako: its config has to say what the mode does, with a section `[mode=do-not-disturb]` and `invisible=1` in it. macOS gives this switch only to the Shortcuts app, so you make a small shortcut once:

1. Open *Shortcuts*, make a new shortcut and call it `Toggle Do Not Disturb`.
2. Add the action **Set Focus**: *Toggle* *Do Not Disturb*.
3. Add **Get Current Focus**, then **Stop and Output** with its result. This is how the phone learns whether it is on. Without it the button still works but cannot show the state.
4. Set `"controls": { "focusShortcut": "Toggle Do Not Disturb" }` and run `./dekko install`.

## Lock

*Lock* shows the login screen at once. *Screens off* only turns the screens off; whether that locks a Mac is up to *System Settings > Lock Screen*.

## Updating

```sh
./dekko update       # says what is new, asks, and brings it
./dekko rollback     # goes back to the version before
```

Dekko never changes itself, and takes only releases that are signed with its key. If a new one does not install, the one from before comes back. [How that works, how to be told about new versions, and how not to be](UPDATING.md)

After a `brew upgrade` of your own, `dekko update` brings the new version to the phone. Running `install` again is always safe: it changes only what is different.

## What it changes, and how to undo it

Dekko adds pages, shortcuts and rules to PhoneBox, all with ids that start with `dekko-`, and changes none of yours. Two settings are different: PhoneBox's own page of shortcuts is told to keep showing only yours, and its display gets the look Dekko was made for (black, no page bar, Shortcuts first), unless you untick that when you apply for the first time. Uninstalling puts both back. It saves a copy of PhoneBox's settings first, and stops if someone else changed them in the meantime. Its own files are in `~/.config/dekko` and `~/.local/share/dekko`, plus up to three LaunchAgents or systemd user services, and `~/.dekko` if you used the script. On Windows they are in `%APPDATA%\Dekko` and `%LOCALAPPDATA%\Dekko`, with an entry in your PATH, in the Start menu, among the installed apps and in what starts with Windows. *Settings > Apps > Installed apps* takes Dekko away again as well.

```sh
dekko status      # what is installed and running
dekko update      # says what is new, and brings it after your yes
dekko rollback    # goes back to the version before
dekko uninstall   # takes it out of PhoneBox and off your computer; keeps your config, icons, token, backups and the times of the stopwatch
```

Dekko never updates itself. It takes only releases that are signed with its key, and if a new one does not install, the one from before comes back. It can tell you about new versions on its settings page, if you switch that on: [docs/UPDATING.md](UPDATING.md).

`uninstall --purge` deletes those as well. If Dekko came with Homebrew, `brew uninstall dekko` takes away the command afterwards.
