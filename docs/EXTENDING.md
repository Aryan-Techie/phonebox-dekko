# Changing Dekko

Most wishes need no code: a deck is one JSON file. The first half is about that, the second about Dekko itself.

## Change a deck

`~/.config/dekko/config.json`, on Windows `%APPDATA%\Dekko\config.json`. [Every setting](CONFIGURATION.md), its [schema](schemas/config.schema.json), and [examples that work](../examples).

The safe way, for a person and for a program that helps one:

```sh
./dekko status --json                                # what is there. Changes nothing
cp ~/.config/dekko/config.json /tmp/deck.json        # work on a copy
./dekko check /tmp/deck.json                         # names a mistake and where it is
./dekko demo --config /tmp/deck.json                 # shows it in the browser, on an invented computer
```

Then show it to the person whose deck it is. After their yes:

```sh
cp ~/.config/dekko/config.json ~/.config/dekko/config.before.json
cp /tmp/deck.json ~/.config/dekko/config.json
./dekko install --dry-run                            # what would change in PhoneBox
./dekko install
```

To go back, copy `config.before.json` over it and install again. PhoneBox's settings from before each change are in `~/.config/dekko/backups`.

- Keep what is in the file. Change the part you were asked about, and leave out what has its default
- A `run` command runs as the user when somebody touches the phone. Show it to them word for word, and keep passwords out of it
- For completion in an editor, add `"$schema": "https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/docs/schemas/config.schema.json"`, or the path of the file here. The address makes your editor ask GitHub for it. Dekko 1.9 and older do not know this key

### From a script

| | |
|---|---|
| Show a popup | [`examples/popup/popup.py`](../examples/popup/popup.py), or `POST http://127.0.0.1:8765/api/push/dekko-notify` with [this](schemas/popup.schema.json) |
| Turn the page | `~/.local/share/dekko/bin/dekko-mac page music`, on Linux `dekko-linux`. `raycast/` does it that way |
| Start, pause or finish the stopwatch | `python3 ~/.local/share/dekko/lib/dekko_stopwatch.py toggle`, or `start 0`, `name 1` for the first of your names, `pause`, `resume`, `finish`. `timer 25` starts one of 25 minutes, `named 1045` your first name for 45, `new 25` asks for a new one, `more` adds five minutes |
| Read how things are | `./dekko status --json` |
| Colours that follow something, on Linux | Write `~/.config/dekko/theme.json` |

### Why there is no MCP server

An agent changes a deck by editing a file, and looks at it with `check`, `demo` and `status --json`. That needs nothing that keeps running. A server for it would be one more thing that listens on the computer, and one that could start the user's commands. If you find something that cannot be done this way, [open an issue](https://github.com/Aryan-Techie/phonebox-dekko/issues).

## Change Dekko itself

Read [the rule about the phone](ARCHITECTURE.md#the-rule-about-the-phone) first. `./dekko demo` shows a change to a page in a second, without a phone.

### A button on Controls

| Where | What |
|---|---|
| `pages/controls/page.html` | The card, with a `data-glyph` from `pages/shared/glyphs.js` |
| `pages/controls/page.js` | A line in `TAPS`, which calls `run('name')`. `HOLDS` if a hold does something |
| `src/dekko/settings.py` | A `_shortcut` in `_shortcuts`. This is what PhoneBox may start |
| `mac/helper/main.swift` | A `case` for the word, and a line in `usage` |
| `helper/dekko_helper/main.py` | The word in `BUTTONS`, and what it calls in `button` |
| `helper/dekko_helper/linux/system.py`, `helper/dekko_helper/windows/system.py` | A function of the same name in both |
| `demo/mac.js` | What the invented computer does |
| `src/dekko/pages.py` | `hidden_controls`, if a setting can switch it off |

`test_every_shortcut_starts_a_known_command` and the browser tests fail while one of them is missing.

### A setting

| Where | What |
|---|---|
| `src/dekko/config.py` | Its default in `DEFAULTS`, and in `check` what it may be, with a sentence that helps |
| `src/dekko/mac.py`, `src/dekko/linux.py`, `src/dekko/windows.py` | `DEFAULTS`, only if it differs there |
| `docs/schemas/config.schema.json`, `docs/CONFIGURATION.md` | The same for people and editors |
| `dashboard/dashboard.js` | A line in `drawParts` |
| `src/dekko/pages.py` | `build_pages` hands it to a page as `CONFIG`, if a page needs it |

If it makes Dekko ask somebody on the internet, it is off by default, and `docs/PRIVACY.md` gets a line.

### A value the computer sends

`agent.push("name", value)` in the helper, for the Mac in `mac/helper/Watcher.swift` and for the others in `helper/dekko_helper/watcher.py`. `onPush('name', (value, fresh) => …)` in the page. Then a row under [Values](ARCHITECTURE.md#values), and `unused_values` in `src/dekko/installer.py` if it belongs to a part that can be off. PhoneBox takes 64 KB for each.

### A place where tasks come from

`src/dekko/tasks.py` runs on the computer by itself and must not import anything else of Dekko, except `notes.py`. `notes.py` is the example to follow: it reads files, gives each task a number, and changes one line when one is done. The name goes into `TASKS_FROM` of the computers that have it.

### A theme

One entry in `pages/shared/themes.json`, and its name in the schema and in `docs/CONFIGURATION.md`. Only `background` and `foreground` have to be there.

### A page

Think twice: [one job per screen](DESIGN.md), and there are five. If it has to be: a folder in `pages/`, an entry in `PARTS` of `src/dekko/pages.py`, its title in `PAGE_TITLES` of `src/dekko/settings.py`, and its name in the `page` command of both helpers.
