# Contributing

Bug reports and small, focused changes are welcome. For something larger, open an issue first, so that nobody builds what does not fit.

[AGENTS.md](AGENTS.md) is the short way in: where things are, what holds everywhere, and how to test. [docs/EXTENDING.md](docs/EXTENDING.md) says which files a new button, setting or theme needs.

## Working on it

```sh
./dekko demo                                  # builds the pages and opens them with an invented computer
npm install                                   # playwright-core, for the browser tests only
npm test                                      # every page and gesture, in an installed Chromium browser
npm run test:safari                           # all screen shapes and the clock from a file in Safari's engine; first: npx playwright-core install webkit
python3 -m unittest discover -s tests/python  # config, builder, installer, tasks, and the tools of this kind of computer
```

The tests never touch a real PhoneBox, Todoist or phone: they bring their own. The browser is one you have (`DEKKO_BROWSER` names another), with a profile that is thrown away.

## What to keep in mind

- **No new dependencies** unless there is no other way. Python's standard library, Swift, plain JavaScript.
- **Three kinds of computer.** What a page shows is the same on all. `DEKKO_COMPUTER=Linux` makes the installer's tests take a Mac for a Linux PC, and `Darwin` the other way.
- **On Windows** `$env:DEKKO_FROM = $pwd; .\install.ps1` installs from the folder you work in. `tests/python/test_windows.py` installs and removes a Dekko for real, so it only runs with `CI=1`, best in a virtual machine.
- **Old phones.** Pages keep to what Chromium 80 knows. A test looks for the usual slips.
- **No personal data**, also not in tests, screenshots or examples. Use `example.com` and made-up names.
- **The phone sends ids and numbers**, never commands, paths or links.
- **Nothing changes by itself.** Dekko shows what is new and asks ([docs/UPDATING.md](docs/UPDATING.md)).
- **A new outside request** is off by default and gets a line in [docs/PRIVACY.md](docs/PRIVACY.md).
- **Design** has [reasons](docs/DESIGN.md). Good ones can change it.

## Add your phone

[dekko.aroice.in/phones](https://dekko.aroice.in/phones/) knows every phone by its real measurements. If yours is missing, copy an entry in [`site/phones.json`](site/phones.json), change it and open a pull request, or [fill in a form](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=phone.yml). Sizes are in millimetres, from the maker's page if there is one. `front` is `none`, `notch`, `drop`, `hole-left`, `hole-centre` or `hole-right`, and a colour whose name you cannot prove has `null` for one.

One change per pull request, with a test when it fixes a bug. Say what you ran, and on which phone if you tried it on one.

## The website

```sh
python3 tools/site.py build/site && python3 -m http.server -d build/site 8000
```

Pages are in `site/pages`, guides and posts are Markdown in `site/guides` and `site/blog`. No library and no build step but that one. The phone is a photo: `site/desk` has the rooms and the phone cut out of them, `places.js` says where its screen is, `screen.js` lays the panel on it, and `home.js` is the tour. The front page is `front.js` and `front.css`; `node tools/front.mjs` and then `uv run --with numpy --with opencv-python-headless python tools/front.py` make its pictures. The number of stars on it is asked for once, when the site is built. A push to `main` publishes it.

## Pictures

`node tools/share.mjs` makes the picture that goes with a link to each page of the website. `node tools/screens.mjs` photographs the panel and `uv run --with numpy --with opencv-python-headless python tools/desk.py` puts it into the photos of the desk (on a Mac, because it cuts the phone out with Apple's Vision). `node tools/overview.mjs` and `tools/overview.py`, run the same way, make those of `/overview/`.

`node tools/media.mjs` makes every picture and video in `docs/media` from the demo. It needs `ffmpeg` and `webp` (`brew install ffmpeg webp`). Name some to make only those: `node tools/media.mjs music tasks overview`. `tools/pictures.json` says which apps and song are in them; `tools/pictures.py` where their icons and the cover come from.
