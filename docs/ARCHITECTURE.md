# How it works

```
 phone                                   Mac
┌───────────────────────┐   PhoneBox    ┌────────────────────────────────────────────┐
│ Dekko's pages         │   connection  │ PhoneBox agent (127.0.0.1:8765)            │
│ (Custom HTML widgets) │ ◄───────────► │   keeps the pages, shortcuts and rules     │
└───────────────────────┘               │      ▲ push values      │ starts            │
   "run dekko-open-mail"                │      │                  ▼                   │
   "run dekko-volume 40"                │ watcher, tasks,     dekko-mac open mail     │
                                        │ meetings            dekko-mac volume 40     │
                                        └────────────────────────────────────────────┘
```

Dekko adds no connection of its own. Values go **to** the phone through PhoneBox's push API under keys that start with `dekko-`. Taps come **back** as PhoneBox shortcuts.

## The rule about the phone

The phone sends the id of a shortcut and at most one number. Never a command, a path or a link. What `open mail` opens is looked up in the config on the Mac; what task 48213 is, in a file on the Mac. Someone with your phone can do what its buttons do, and no more. PhoneBox's own settings do not contain your sites' addresses either.

## Parts

| | |
|---|---|
| `pages/` | The five pages. `shared/` is what they have in common |
| `src/dekko/pages.py` | Puts the files of a page together, in order. No bundler, no framework |
| `src/dekko/config.py` | Reads and checks `config.json` |
| `src/dekko/settings.py` | What Dekko adds to PhoneBox's settings. Plain functions from old settings to new ones |
| `src/dekko/installer.py` | Install, status, uninstall |
| `src/dekko/dashboard.py`, `dashboard/` | `./dekko settings`: a small server for this Mac only, and its page. The preview is the demo with your settings |
| `src/dekko/tasks.py` | Todoist. Runs on the Mac by itself, so it imports nothing of Dekko |
| `mac/helper/` | `dekko-mac`: what taps do, and the watcher |
| `mac/meetings/`, `mac/recorder/` | Two small apps, because macOS gives calendar and screen access to apps by name |
| `demo/` | The pages with an invented Mac |

## Pages

PhoneBox shows a Custom HTML widget in a frame with `sandbox="allow-scripts"`: no cookies, no storage, no secure context, and only the bridge `window.phonebox` to the outside. State that has to survive a reload is therefore kept as a push value on the Mac.

PhoneBox keeps the page on screen and its neighbours alive. So:

- **A page that cannot be seen stops its timers.** `whileVisible()` in `base.js` is the only way to start a repeating one.
- **A page can start without a size.** Its frame may get one only later, and without a `resize` event. Sizes belong in CSS; a script measures when something is shown or touched, not when it starts.
- **Old news is not news.** A page that comes back gets all values again. `onPush(key, fn)` tells `fn` whether a value is *fresh*, under ten seconds old. Popups and hotkeys act on fresh ones only.
- **Mac controls and Standby** are frames inside Shortcuts, since PhoneBox only knows left and right. `layers.js` hands them the same bridge, moves them with the finger, and tells each one with a real `true` or `false` whether it is on screen.

## Values

| Key | |
|---|---|
| `dekko-running` | Ids of open apps and sites: `["mail", "docs"]` |
| `dekko-outputs` | `[{ n, name, kind, on }]` |
| `dekko-locked`, `dekko-music` | `true` or `false`. Two PhoneBox rules turn the page on them |
| `dekko-cover` | The cover as a square JPEG in a data address, below PhoneBox's 64 KB limit |
| `dekko-tasks` | `{ today: [...], inbox: [...] }` |
| `dekko-meetings` | `{ calendars: [...], events: [...] }` |
| `dekko-dnd`, `dekko-recording`, `dekko-lyrics` | How these three are |
| `dekko-notify` | A [popup](CONFIGURATION.md#your-own-popups) |
| `dekko-go` | `{ to }`: a page, `next` or `previous` |

Song, volume, battery and load come from PhoneBox itself.

## The watcher

It waits for macOS to say that an app opened, the lock changed or a sound device came. Only tabs and the song have to be asked for: tabs every 4 s and only while that browser is in front, the song every 2 s from PhoneBox. With no phone connected, or nobody at the Mac and the phone for two minutes, it slows down to one look every 10 s.

## Installing

1. Read and check the config, PhoneBox's version, and what the Mac has.
2. Build what changed, all compilers at once.
3. Build the pages, with icons read from the Mac.
4. `GET /api/settings` with its version. Add Dekko's items or update them where they are; every other item, field and order stays, also a widget you put on one of Dekko's pages. Only ids that Dekko wrote down as its own are ever removed.
5. Save the old settings to `~/.config/dekko/backups` (the last ten are kept).
6. `PUT /api/settings` with the same version. If the settings changed since step 4, PhoneBox refuses and nothing is saved.
7. Start the LaunchAgents.

A second run finds nothing to change and saves nothing. A page you switched off in PhoneBox stays off.
