# Working on Dekko

For coding agents, and for anyone new here. Dekko turns an old phone into a touch panel for a computer. It is an add-on for [PhoneBox](https://github.com/ersinkoc/phonebox): Dekko writes pages, shortcuts and rules into PhoneBox's settings, and a small helper on the computer does what a tap asks for.

## First: what is wanted?

| | Then |
|---|---|
| Somebody wants *their own* deck changed: apps, colours, commands, tasks | Edit `config.json`, no code. Follow [the safe way](docs/EXTENDING.md#change-a-deck) |
| Something should pop up on the phone | [`examples/popup/popup.py`](examples/popup/popup.py), no code |
| Dekko itself should do something new, or has a bug | [Where things go](docs/EXTENDING.md#change-dekko-itself) |
| A release | [docs/RELEASING.md](docs/RELEASING.md). Only the maintainer publishes |

## Ask the person first

These act on a computer and a phone that somebody uses. Say what will happen and wait for a yes:

- `./dekko install`, `uninstall`, `update`, `rollback`, `pair`, `token`, and *Apply* on the settings page
- changing `~/.config/dekko/config.json`. Work on a copy until then
- pushing, tagging, releasing, or posting anything anywhere

Safe at any time: `./dekko check`, `demo`, `status`, `status --json`, `install --dry-run`, and all tests. `update --check` changes nothing either, but asks github.com.

Never read or print `todoist-token`, PhoneBox's own `config.json` (it holds access tokens) or anything in `backups/`. Never photograph a real deck for a picture: `./dekko demo` has an invented one.

## Rules that hold everywhere

1. **The phone sends ids and numbers.** Never a command, a path or a link. The computer looks up what an id means.
2. **Local first.** No server, no account, no statistics. A new request to the outside is off until the user turns it on, says nothing about them, and gets a line in [docs/PRIVACY.md](docs/PRIVACY.md).
3. **Nothing changes by itself.** Dekko shows what is new and asks. No code runs that was not proven first ([docs/UPDATING.md](docs/UPDATING.md)).
4. **Three kinds of computer.** What a page shows is the same on macOS, Windows and Linux. What differs sits behind `src/dekko/computer.py`, and in `mac/`, `helper/dekko_helper/linux/` and `helper/dekko_helper/windows/`.
5. **What is not Dekko's stays as it is.** In PhoneBox, Dekko owns only ids that start with `dekko-`.
6. **No dependencies.** Python 3.9's standard library, Swift, plain JavaScript that Chromium 80 knows. `playwright-core` is for tests only.
7. **No personal data**, also not in tests, examples, pictures or commit messages. `example.com` and made-up names.
8. **Claim only what was tried.** [docs/TESTING.md](docs/TESTING.md) says what that is.

## Where things are

| | |
|---|---|
| `pages/` | What the phone shows, one folder for each page. `shared/` is what they have in common |
| `src/dekko/` | The command `dekko`. `cli.py` is the way in, `config.py` checks the config, `settings.py` says what goes into PhoneBox, `installer.py` puts it there, `updates.py` brings new versions |
| `helper/dekko_helper/`, `mac/helper/` | What a tap does, and the watcher: in Python for Windows and Linux, in Swift for the Mac |
| `dashboard/` | The settings page, served by `src/dekko/dashboard.py` |
| `docs/schemas/` | JSON Schemas of `config.json`, of a popup and of a release |
| `examples/` | Decks and a script that work as they are |
| `site/`, `tools/` | The website, and what makes pictures and releases |
| `tests/` | `python/`, `browser/`, and `fakes/`, which stand for PhoneBox, Todoist and the systems' tools |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how they work together, [docs/DESIGN.md](docs/DESIGN.md) why it looks as it does.

## Try it and test it

```sh
./dekko demo                                       # every page with an invented computer; prints the file it made
cd tests/python && python3 -m unittest test_config # one module, seconds
python3 -m unittest discover -s tests/python       # all of them, a few minutes
npm install && npm test                            # pages, settings page and website in an installed Chromium browser
npm run test:safari                                # screen shapes in Safari's engine
```

The tests bring their own PhoneBox and home folder, and never touch yours. `test_windows.py` installs a real Dekko, so it runs only on Windows with `CI=1`.

## Before you say it is done

- The tests for what you touched pass, and a fixed bug has a test that failed before
- A new setting is in `config.py`, the schema, `docs/CONFIGURATION.md` and the settings page. `test_agents.py` and `test_config.py` find what is missing
- It works on all three systems, or the docs say where not
- `CHANGELOG.md` says it in the words of a user, if one will notice
- Commit messages say what changed and why, in plain words, without footers about who or what helped
