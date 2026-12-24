# Contributing

Bug reports and small, focused changes are welcome. For something larger, open an issue first, so that nobody builds what does not fit.

## Working on it

```sh
./dekko demo                                  # builds the pages and opens them with an invented computer
npm install                                   # playwright-core, for the browser tests only
npm test                                      # every page and gesture, in an installed Chromium browser
python3 -m unittest discover -s tests/python  # config, builder, installer, tasks, Mac and Linux tools
```

The tests never touch a real PhoneBox, Todoist or phone: they bring their own. The browser is one you have (`DEKKO_BROWSER` names another), with a profile that is thrown away.

## What to keep in mind

- **No new dependencies** unless there is no other way. Python's standard library, Swift, plain JavaScript.
- **Two kinds of computer.** What a page shows is the same on both. `DEKKO_COMPUTER=Linux` makes the installer's tests take a Mac for a Linux PC, and `Darwin` the other way.
- **Old phones.** Pages keep to what Chromium 80 knows. A test looks for the usual slips.
- **No personal data**, also not in tests, screenshots or examples. Use `example.com` and made-up names.
- **The phone sends ids and numbers**, never commands, paths or links.
- **A new outside request** is off by default and gets a line in [docs/PRIVACY.md](docs/PRIVACY.md).
- **Design** has [reasons](docs/DESIGN.md). Good ones can change it.

One change per pull request, with a test when it fixes a bug. Say what you ran, and on which phone if you tried it on one.

## Pictures

`node tools/media.mjs` makes every picture and video in `docs/media` from the demo. It needs `ffmpeg` and `webp` (`brew install ffmpeg webp`). Name some to make only those: `node tools/media.mjs music tasks overview`. `tools/pictures.json` says which apps and song are in them; `tools/pictures.py` where their icons and the cover come from.
