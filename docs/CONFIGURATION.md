# Configuration

The easy way is `./dekko settings`, a page in your browser with a preview of the phone. It runs only while it is open and only on your computer. It writes the file below, keeps what you wrote there by hand, and saves the version before as `config.before.json`.

PhoneBox has a page editor of its own, and Dekko's pages show up in it too. Leave them alone there: for that editor the whole page is a single widget without tiles, and the next *Apply* writes the page anew. It is the right place for pages with PhoneBox's own widgets, which stay beside Dekko's: *New page*, *Blank page*, and *Layout* instead of *Live preview* to move things.

Everything is in `~/.config/dekko/config.json`, on Windows in `%APPDATA%\Dekko\config.json`. Leave out what you do not need: the value in the table is used instead. Run `./dekko install` after a change. A mistake is named with its place, and nothing is installed. `./dekko check` only looks for mistakes, also in a copy: `./dekko check copy.json`. [A schema](schemas/config.schema.json) helps editors, and [these examples](../examples) work as they are.

## General

A new installation takes `clock` and `locale` from your computer: 12 or 24 hours, and the language if it is English, Portuguese or Chinese. With any other the phone starts in English, because nobody has translated Dekko into it yet.

| Setting | Default | |
|---|---|---|
| `phonebox` | `"http://127.0.0.1:8765"` | PhoneBox's address on this computer. Others are refused |
| `clock` | `"12h"` | or `"24h"` |
| `locale` | `"en-GB"` | How dates are written, as a language tag. The words on the phone follow where [somebody has translated them](../pages/words): so far Brazilian Portuguese, `"pt-BR"`, and Chinese in simplified characters, `"zh-CN"` |
| `weekStarts` | `"auto"` | The first day of a week, in the month on Standby and in the weeks of the stopwatch. `"auto"`: as in the country of `locale`, a Sunday for `"en-US"` and a Monday for `"en-GB"`. Or `"monday"`, `"sunday"`, `"saturday"` |
| `font` | `null` | `null` uses the phone's own font. The name of a [Google font](https://fonts.google.com), such as `"Inter"`, makes the phone load it from Google |
| `theme` | `"dekko"`, on Windows and Linux `"desktop"` | The colours of every page, see below |
| `wallpaper` | `false`, on Linux `true` | What is behind every page but Music. `"phonebox"`: the picture you chose in PhoneBox. `true`, on Linux and Windows with `theme` `"desktop"`: your desktop's wallpaper. `false`: nothing. [More](#a-picture-behind-the-pages) |
| `browsers` | `["Google Chrome"]`, on Windows and Linux `["default"]` | Your browsers, by the name of the app: Safari and those made from Chromium. The first one opens the sites that name no other. `"default"` is the desktop's own choice (not on a Mac) |

### Themes

`theme` is one of these:

- `"dekko"`: black, with the colours of the pictures in the README
- `"tokyo-night"` `"catppuccin"` `"gruvbox"` `"nord"` `"rose-pine"` `"everforest"` `"kanagawa"` `"latte"`
- `"desktop"`, on Linux: the colours of your desktop. The phone changes with it, at once. Read from [Omarchy](https://omarchy.org)'s current theme, or from `~/.cache/wal/colors.json`, which pywal writes and other tools can. Any other tool can write `~/.config/dekko/theme.json`, an object like the one below. Without any of these it is `"dekko"`. On Windows: light or dark, as your apps are, with your accent colour
- colours of your own: `{ "background": "#1a1b26", "foreground": "#c0caf5" }`. You can add `accent`, `red`, `orange`, `yellow`, `green`, `cyan` and `purple`. The shades between are made from the first two, so light themes work as well

Music keeps the colours of the cover in every theme.

### A picture behind the pages

**The one you chose in PhoneBox,** on every computer: `"wallpaper": "phonebox"`, or *PhoneBox's picture* under *Behind the pages* in `./dekko settings`. You choose it in PhoneBox's own settings: under *Display*, *Wallpaper*, for every page, or under *Pages*, *Photo background*, for a single one, also a slideshow. How dark it is, a blur and which part of it is shown are set there too, and a change shows on the phone within about a second.

Dekko lays a veil in its own colours over it, thin with a dark theme and thicker with a light one, so that every word stays easy to read with any picture. That holds for the 45 % by which PhoneBox darkens a picture unless you change it: with less, look at the small words. Music keeps its cover, and shows the picture while nothing plays. If you change PhoneBox's own theme to *White*, or from it to another, press *Apply* once more. *White* goes with a light theme here: a dark one leaves next to nothing of the picture.

<img src="media/wallpapers.webp" width="620" alt="The page with the apps four times, each before another wallpaper: mountains, dunes in the evening, a bay, green hills">

**Your desktop's wallpaper,** on Linux and Windows with the theme `"desktop"`. On Windows it is the picture Windows shows, also of a slide show or its picture of the day. On Linux Dekko takes it from Omarchy, GNOME, KDE Plasma, Cinnamon, MATE, Xfce, LXQt and Budgie. On Hyprland, Sway and niri it asks what shows it there: swaybg, swww (now called awww), hyprpaper or pywal. The phone follows within a few seconds when you change it. Anywhere else on Linux, or for another picture than on your screen, make a link:

```sh
ln -sfn ~/Pictures/hills.jpg ~/.config/dekko/wallpaper
```

It is dimmed until every word on the page is easy to read: a dark theme lets less of a bright picture through, a light theme less of a dark one. From a video the phone gets the first picture, which needs `ffmpeg`. Of a slide show it gets the picture the desktop names. On Linux Dekko makes the picture small with ImageMagick or `ffmpeg`; without either there is none. The phone gets it from your computer, and nobody else does. `"wallpaper": false` leaves it out.

## Shortcuts

`shortcuts.grid` holds up to 12 items, `shortcuts.dock` up to 6. An item opens or runs one thing:

```json
{ "name": "Notes", "app": "Notes" }
{ "name": "Mail", "url": "https://mail.example.com/inbox", "match": "mail.example.com" }
{ "name": "Publish", "run": "cd ~/Projects/site && make publish", "glyph": "rocket" }
{ "name": "Projects", "path": "~/Projects" }
{ "name": "Focus", "shortcut": "Start Focus Time" }
{ "name": "Save", "keys": "cmd+s" }
```

`shortcuts.more` holds up to 4 further pages of tiles. [More about them](#more-pages-of-tiles).

| In an item | |
|---|---|
| `name` | The words under the icon |
| `app` | An app's name, path or bundle id; on Linux its name or the name of its `.desktop` file; on Windows its name in the Start menu or the path of its program. Web apps you installed from a browser count as apps |
| `url` | A site. A tap shows its tab, or opens it. A hold closes that one tab. On Windows and Linux a Chromium browser gives each site a window of its own instead |
| `run` | A command in one line, see below |
| `path` | A file or folder, opened in its usual app |
| `shortcut` | The name of a shortcut in Apple's Shortcuts app (Mac only). It runs like a command |
| `keys` | A key combination, or several with commas between them, see below |
| `match` | A part of an address that means "this site is open", wherever it stands in the address. Left out, every page of the same site at or below the path of `url` counts |
| `browser` | The browser for this site, if not the first of `browsers` |
| `icon` | The path of a picture of yours: PNG, JPEG, WebP, ICNS on a Mac, ICO on Windows or SVG on Linux, any size. Mostly easier: the icons folder, below |
| `glyph` | One of the drawings below, on a coloured tile |
| `colours` | The tile's two colours, top and bottom: `["#5e5ce6", "#3634a3"]` |

Apps and folders bring their own icon. A site without a picture or `glyph` shows its first letter, a command a bolt, keys a keyboard.

### More pages of tiles

Twelve are not enough, or one job has buttons of its own? Give it a page:

```json
"shortcuts": {
  "grid": [ … ],
  "dock": [ … ],
  "more": [
    { "name": "Editing", "grid": [ { "name": "Cut", "keys": "cmd+b", "glyph": "cut" } ] }
  ]
}
```

Up to 4 pages, each with a `name`, a `grid` of up to 12 and, if you like, a `dock` of up to 6. They lie to the right of the first page, one sideways swipe apart, and small dots at the bottom show where you are. Without a `dock` of its own a page keeps the first one's, as on the home screen of a phone; `"dock": []` shows none. Controls and Standby are above and below each of them, as everywhere. In `dekko settings` you add, fill and rename them with the mouse.

### Commands

A tap runs the command in your own shell (on Windows in `cmd`), in your home folder, as if you had just logged in. The phone shows a dot while it runs, then a tick, or a cross if it failed. A second tap does nothing until it has ended; a hold stops it and all it has started. So a server you develop with is a switch: tap for on, hold for off.

- Nobody can type an answer to it: a command that asks something fails or waits.
- What it printed is in `~/.local/share/dekko/state/run-<name>.log` until the next time. Beyond 5 MB only the last megabyte stays.
- It goes on when PhoneBox ends or restarts.
- The phone and PhoneBox know only its name. The command stays in this file, so keep passwords out of it, as you would with any script.

### Keys

A tap presses them in the app you are working in, as if you had done it on the keyboard: `cmd+s`, `ctrl+shift+m`, `f13`. With commas they are pressed one after another, up to 20: `cmd+a, cmd+c`. A tile always presses the same keys, whatever app is in front.

In `dekko settings` you can press them instead of typing them. [`examples/decks/ableton.json`](../examples/decks/ableton.json) is a whole page of them, for Ableton Live.

| | |
|---|---|
| Held | `ctrl` `shift` `alt` or `option`, `cmd` or `win` or `super` |
| Pressed | letters and digits, `f1` to `f24` (on a Mac to `f20`), `enter` `tab` `esc` `space` `backspace` `delete` `insert` `home` `end` `pageup` `pagedown` `up` `down` `left` `right` `printscreen`, `minus` `equals` `comma` `period` `slash` `semicolon` `bracketleft` `bracketright`, `numpad0` to `numpad9`, `numpadadd` `numpadsubtract` `numpadmultiply` `numpaddivide` `numpaddecimal` `numpadenter` |
| Not on a Mac | `playpause` works only with the Music app there, `nexttrack` `prevtrack` `mute` `volumeup` `volumedown` `numlock` not at all |

PhoneBox does the pressing, so it needs to be allowed to:

- **Mac:** System Settings, Privacy & Security, Accessibility, PhoneBoxAgent: switch it on once. If it is on already and nothing happens, remove it with the minus and add it again.
- **Linux:** `xdotool` on X11, `wtype` on Hyprland, Sway and the like, `ydotool` on KDE and GNOME with Wayland, which needs [a little setup](https://github.com/ersinkoc/phonebox/blob/main/docs/SETUP.md).
- **Windows:** nothing. Only a window that runs as administrator does not take them.

Unlike a command, the keys are in PhoneBox's settings too, because PhoneBox is what presses them. So don't put a password into them. The phone knows only the tile's name.

### Your own icons

Put a picture with the shortcut's name into `~/.config/dekko/icons`, such as `GitHub.png` or `Safari.icns`, and run `./dekko install`. It is cut to its visible edge and resized, so icons from different places sit in one line. It goes before the app's own icon and before a `glyph`; only `icon` goes before it. `./dekko icons` says where each icon comes from, and `./dekko icons --open` opens the folder and [macOSicons](https://macosicons.com).

macOSicons is a good place to look, above all for sites: thousands of icons in the shape macOS uses, made by its community. They belong to the people who made them and are [free for personal use](https://macosicons.com/terms). That is why Dekko does not ship any or fetch them for you, and why you should ask the maker before you publish pictures or a copy of your deck with them. Dekko has nothing to do with macOSicons.

**Drawings:** `message` `chat` `mail` `globe` `terminal` `code` `branch` `notes` `calendar` `tasks` `music` `photos` `folder` `pen` `book` `sliders` `cloud` `chart` `camera` `home` `heart` `pin` `bag` `game` `feather` `bolt` `rocket` `timer` `server` `keyboard` `undo` `redo` `save` `copy` `cut` `join`

The drawings of the pages themselves work too: `speaker` `muted` `moon` `capture` `record` `lock` `screens` `power` `laptop` `headphones` `monitor` `star` `inbox` `check` `down` `arrow` `repeat` `flag` `today` `sun` `sofa` `nextweek` `nodate` `done` `open` `refresh` `cross` `play` `pause` `previous` `next` `lyrics` `bell` `spark` `video` `clock` `alert`

## Parts you can switch on

| Setting | Default | |
|---|---|---|
| `stopwatch.enabled` | `false` | The [Stopwatch page](SETUP.md#stopwatch): how long you really worked, today and in the last seven days |
| `stopwatch.names` | `[]` | What you spend your time on, such as `["Writing", "Study"]`: up to 50, each is one tap on the page. *+ New* on the phone adds one, and a hold on one there removes it. With the Tasks page on, today's tasks stand beside them |
| `stopwatch.lengths` | `[15, 25, 45, 60, 90]` | How long a timer can be, in minutes: one to six numbers, each is one tap on the page |
| `stopwatch.goal` | `0` | Hours a day that you want to reach, such as `4`. The page draws a line there. `0` is none |
| `stopwatch.sound` | `true` | The computer plays a sound when a timer or a break is over |
| `stopwatch.line` | `true` | Your names and tasks on the page, and the question what the time was for. `false` leaves only the stopwatch and the timer |
| `stopwatch.tasks` | `true` | With the Tasks page on: the tasks of today are on the Stopwatch page, each is one tap |
| `stopwatch.inbox` | `false` | Those of the inbox as well, after them |

The goal, the sound and these three can be changed on the phone, behind the three dots. What you choose there is written into this file.

| Setting | Default | |
|---|---|---|
| `tasks.enabled` | `false` | The Tasks page |
| `tasks.from` | `"todoist"` | Where the tasks are: `"todoist"`, which needs a [token](SETUP.md#tasks), `"notes"`, or on a Mac `"reminders"` |
| `tasks.notes` | `null` | For `"notes"`: the path of a Markdown file, a `todo.txt`, or a folder such as an Obsidian vault. [What it reads and writes](SETUP.md#tasks-from-your-notes) |
| `tasks.lists` | `[]` | For `"reminders"`: the names of the lists to show. Empty shows all. [More](SETUP.md#tasks-from-apples-reminders) |
| `tasks.refresh` | `"pull"` | How you have the lists read again at once. A tap on the number beside a title always does it. `"pull"`: so does pulling a list down until the phone buzzes, and Controls does not open from this page. `"tap"`: so does a tap on *Today*, and a swipe down opens Controls as on every other page. With Todoist a tap on *Inbox* opens [your projects](SETUP.md#tasks-from-todoist) either way |
| `meetings.enabled` | `false` | Meetings on Standby, and a popup before one starts |
| `meetings.calendars` | `[]` | Groups of calendars: `{ "name": "Work", "include": ["Team"] }`, on a Mac also whole accounts. Empty shows all of them together |
| `meetings.minutesBefore` | `2` | When the popup comes. `0` turns it off |
| `meetings.links` | `[]` | More video calls to recognise: `{ "name": "Huddle", "host": "huddle.example.com" }`. Meet, Zoom, Teams, Webex, FaceTime, Whereby and Jitsi are known |
| `recorder.enabled` | `false` | The Record button. Needs macOS 15, Windows 10 version 1903, or `gpu-screen-recorder` or `wf-recorder` on Linux |
| `recorder.folder` | `"~/Movies"`, on Windows and Linux `"~/Videos"` | Where recordings go |
| `recorder.microphone` | `true` | Record your voice as well. `wf-recorder` takes one source: with this on it records your voice and not the computer's sound |

## Controls

| Setting | Default | |
|---|---|---|
| `controls.hideOutputs` | `[]` | Sound outputs you never use, by a part of their name |
| `controls.screenshot` | `"system"` | `"system"` opens the computer's own screenshot tool. An app link starts another one, for example `"shottr://grab/area"` |
| `controls.screenshotFolder` | `"~/Desktop"`, on Linux `"~/Pictures"`, on Windows `"~/Pictures/Screenshots"` | What a hold on Screenshot opens |
| `controls.focusShortcut` | `null`, on Windows 11 and Linux `"auto"` | Mac: the name of your [Do Not Disturb shortcut](SETUP.md#do-not-disturb). Windows and Linux: `"auto"` uses your desktop's own switch. `null` hides the button |

## Music

| Setting | Default | |
|---|---|---|
| `music.island` | `true` | The song at the upper edge of every other page while music plays. A tap pauses it or goes on, a hold opens Music |
| `music.lyrics` | `true` | The Lyrics button. It asks LRCLIB, only while the lyrics are open |
| `music.openPage` | `true` | Go to Music when music starts |
| `music.coverSearch` | `null` | A country code such as `"US"` looks covers up in Apple's song search. `null` uses the picture the player gives |
| `music.ignore` | `[]` | Players that show films or talks, by the name of the app, for example `["Nuvio"]`. The phone does not go to Music for them |
| `music.always` | `[]` | The opposite: players that open the Music page whatever they play, also those that Dekko takes for players of films |

## AI agents

| Setting | Default | |
|---|---|---|
| `agents.enabled` | `false` | The Agents page, to the right of Music |
| `agents.show` | `"both"` | `"sessions"`: who waits, works or is done. `"limits"`: what is left of your five hours and your week. `"both"`: one beside the other |
| `agents.count` | `"used"` | A ring fills with what you have used. `"left"`: it empties to what is left |
| `agents.branch` | `"auto"` | The Git branch a session works on, see below. `"always"`: on a Mac also for projects in Documents, Desktop, Downloads or on another disk. `"never"`: no branches |
| `agents.clear` | `0` | Minutes after which a finished session leaves the page, up to 600. It comes back when it works again. What waits for you stays, and an error stays for at least a quarter of an hour. `0`: sessions stay for as long as PhoneBox lists them, which is up to three hours for OpenCode, also after you close it |
| `agents.hide` | `[]` | What to leave out, by the names on the page: an agent or an account (`"Codex"`), or one kind of limit (`"Week"`) |

PhoneBox finds the sessions and reads the limits, on your computer. Claude Code, Codex and Grok are there by themselves. **OpenCode, Cursor, Antigravity, Copilot, Kiro, Cline and others are off until you switch them on in PhoneBox:** Settings, General, such as *Show OpenCode sessions*. The limits of Claude and Codex are always there. Those of other providers are, while one of PhoneBox's own pages shows them. OpenCode Go needs its API key and a tick under *AI quotas*, too.

A tap shows a session's window. That works when the session was started in a window on this computer. For tmux and [herdr](https://herdr.dev) Dekko asks them for the pane and shows the terminal that has them open. Sessions that PhoneBox knows no process of, which is all of OpenCode and most of Codex, open their details instead. OpenCode's sessions work, are done or have failed, but never say that they wait for you: PhoneBox does not know it.

OpenCode's sessions have the name of their project, because PhoneBox keeps the titles to itself: OpenCode makes those from what you wrote. To see them, switch on *Show OpenCode session titles* in PhoneBox: Settings, General.

Beside a session stand its project and its branch, so two checkouts of one project can be told apart. A worktree has the name of the repository it belongs to, whatever its folder is called. `main`, `master` and `trunk` are left out unless two sessions work on the same project. Hold a session for the branch in any case, and for its folder.

macOS asks you before a program reads Documents, Desktop, Downloads or another disk. That question should not come out of nowhere, so projects there have no branch until you set `"always"`. macOS then asks once whether `dekko-mac` may read them, and maybe again after an update of Dekko. Windows tells no program which folder another one works in, so there are no branches there.

### Allow or deny on the phone

When Claude Code or Codex asks whether it may run something, the question can come to the phone: which project, the command or the file, and two buttons, *Deny* and *Allow*. It comes up over whatever page is there. Switch it on in `dekko settings`, under *AI agents*. It works at once, without *Apply*.

- **It needs PhoneBox's app on an Android phone or tablet.** With only an iPhone, an iPad or another browser, no question comes: PhoneBox waits for its app
- **If nobody taps** within a minute and a half, or no phone is there, the agent asks in its terminal as it always did. Claude Code takes an answer there at any time, and the question leaves the phone
- **What can change something** needs a second tap on *Allow*
- **Codex** wants you to trust the hook once: start a new session and type `/hooks`

This is PhoneBox's own, and Dekko only turns the switch. PhoneBox writes a hook into the agent's settings, `~/.claude/settings.json` or `~/.codex/hooks.json`, leaves the hooks you have there, and keeps a copy of the file from before beside it. `uninstall` takes out what you switched on here. PhoneBox can do the same for OpenCode, Cursor and others, and has more to choose, such as only while you are away from the keyboard: Settings, General, *AI coding agent permission prompts*.

## Tablets

| Setting | Default | |
|---|---|---|
| `tablet.beside` | `"auto"` | What an iPad or another tablet shows next to your shortcuts. `"auto"`: Music while something plays, and your tasks a minute after it stopped, or the clock if Tasks is off. Always the same first: `"tasks"`, `"music"`, `"agents"` or `"clock"`. `"none"`: one page at a time, as on a phone |

A sideways swipe on that half goes on to the next page there. With Tasks on, the Music page has your tasks beside it as well. Phones are not touched by this.

## Standby and popups

| Setting | Default | |
|---|---|---|
| `standby.onLock` | `true` | Show Standby while the computer is locked |
| `standby.whenAway` | `10` | Minutes without a touch of the computer until Standby comes by itself. Not while something plays or you are in a call. `0` turns it off |
| `standby.darkAfter` | `30` | Minutes until the screen goes dark: PhoneBox's night clock, as dim as PhoneBox's settings say under Night mode. A touch wakes it for a moment. `0` turns it off |
| `standby.quotes` | `"built-in"` | or your own: `[["Text", "Who said it"]]`. An empty list `[]` shows none |
| `popups.sessions` | `true` | Say when an AI session has finished or needs you |

On Linux the two times need a desktop that tells programs about them: GNOME does, every desktop on X11, and with Wayland Hyprland, Sway, niri and KDE Plasma.

### Take care of the screen

A phone that is on all day wears: an OLED screen keeps a shadow of what never moves, and an LCD loses brightness. Dekko does this about it:

- When you leave, Standby comes, and later the dark screen. Both are above.
- Standby moves by a few pixels every other minute.
- PhoneBox can move every page a little (pixel shift). `./dekko install --recommended` turns it on, and the settings page does when you install from there for the first time. If you have Dekko already: PhoneBox, Settings, General, OLED burn-in protection. There you can also dim the phone after a time without a touch, whether you are at the computer or not.

## Notifications of your apps

On Windows and Linux. What Slack, Telegram or any other app says in a notification comes up as a popup on the phone, too. The computer shows it as before.

| Setting | Default | |
|---|---|---|
| `notifications.enabled` | `false` | Turn it on |
| `notifications.show` | `"title"` | How much of it. `"app"`: only which app, such as *Slack, New notification*. `"title"`: its title, which in most messengers is who wrote, and the app; a tap shows the text. `"all"`: the text right away |
| `notifications.from` | `"picked"` | Only from the apps in `notifications.apps`. `"every"`: from every app, so also codes from your bank |
| `notifications.apps` | `[]` | The apps, by a part of their name as your computer shows it: `["Slack", "Telegram"]`. In `dekko settings`, *Choose an app* has a list of them. Empty: none |

Whoever can see the phone can read them. That is why it is off until you turn it on, and why nothing comes while the computer is locked or on Do Not Disturb. What you choose not to show does not go to the phone at all, except the text behind a tap. [What is kept of it](PRIVACY.md#what-the-phone-gets)

A tap also shows a button, *Open Slack*, that brings the app to the front on the computer or starts it. It is there for apps on your computer, not for a script that sends a notification, and only for apps the phone may hear from.

A website in a browser is an app of the browser's name. Several messages of one app that come together are one popup with their number. On Windows an app may need your word first: *Settings > Privacy & security > Notifications*. macOS gives no program the notifications of others, so on a Mac it does nothing.

## Microphone and camera

| Setting | Default | |
|---|---|---|
| `live.show` | `true` | A red light at the upper edge of every page while an app uses a microphone or a camera. A tap mutes the microphone |
| `live.ignore` | `[]` | Apps that may listen without a light, by a part of their name: `["dictation"]` |

A tap mutes every microphone in use, for all apps at once, whatever the app itself shows. When the last app stops listening Dekko takes the mute back, so the next call never starts muted. Nothing is recorded for this: Dekko asks the computer the same question as the dots in the menu bar. To name the app that listens, a Mac needs macOS 14.2.

## New versions

| Setting | Default | |
|---|---|---|
| `updates.check` | `false` | Look for a new version when the settings page opens, once a day at most, and show a small button there if there is one. It asks `github.com` and says nothing about you. Nothing is fetched or changed by it. [How updates work](UPDATING.md) |

## Your own popups

Anything on your computer can show one, through PhoneBox's push API:

```sh
curl -H 'Content-Type: application/json' http://127.0.0.1:8765/api/push/dekko-notify -d '{
  "id": 1, "title": "Backup finished", "text": "212 GB in 14 min", "badge": "done",
  "details": [["Drive", "Attic"], ["Errors", "0"]]
}'
```

`badge` is `done`, `video`, `alert` or left out. `ms` is how long it stays (10000). Use a new `id` each time, so the same words can show twice.
