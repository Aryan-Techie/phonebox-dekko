<h1 align="center">Dekko</h1>

<p align="center"><b>Your Mac at a glance.</b><br>
A spare Android phone becomes a calm touch panel for your apps, tasks, music and controls.</p>

<p align="center"><picture>
<source media="(prefers-reduced-motion: reduce)" srcset="docs/media/hero.webp">
<img src="docs/media/loop-desk.webp" width="860" alt="An old Android phone on a small desk stand. It shows app icons and a dock, then the song that is playing, then a clock with the next meetings">
</picture></p>

<p align="center">
<a href="docs/media/overview.mp4"><b>Watch the 40 second tour</b></a> ·
<a href="#try-it-without-a-phone">Try it in your browser</a> ·
<a href="#quick-start">Install</a> ·
<a href="docs/PRIVACY.md">Privacy</a>
</p>

*Dekko* is British slang for a quick look, from the Hindi *dekho*. It is an add-on for [PhoneBox](https://github.com/ersinkoc/phonebox), the open source desk panel that connects the phone to your computer. PhoneBox does the connecting; Dekko brings its own pages, a small Mac helper and an installer that can take everything out again.

## What is on it

Three pages side by side, with two more above and below the middle one:

|  | **Mac controls**<br>swipe down |  |
|:---:|:---:|:---:|
| **Tasks** | **Shortcuts** | **Music** |
|  | **Standby**<br>swipe up |  |

### Shortcuts

<img src="docs/media/loop-apps.webp" width="620" alt="Tapping icons opens apps, holding one quits it">

Your apps and websites, with their own icons, read from your Mac when you install. Tap to open or bring to the front, tap again to hide, hold to quit an app or close a site's tab. A dot shows what is running. A website finds its open tab instead of opening another one.

### Two layers

<img src="docs/media/loop-layers.webp" width="620" alt="Swiping down shows Mac controls, swiping up shows Standby">

Swipe down for **Mac controls**: volume, sound output, battery, processor, memory, storage and network, Do Not Disturb, screenshot, screen recording, lock, screens off and sleep. Hold *Screenshot* for the folder, hold *Lock* for the screen saver.

<img src="docs/media/loop-volume.webp" width="620" alt="The volume slider follows a finger, then the sound output changes">

### Standby

<img src="docs/media/desk-standby.webp" width="620" alt="The phone shows the time, the weather, the next meetings and a quote by Marcus Aurelius">

<img src="docs/media/loop-standby.webp" width="620" alt="The phone changes to a clock when the Mac locks">

Swipe up, or just lock the Mac: a clock with the weather, your next meetings with a Join button, what is playing, quotes, and how far the day, month and year have come. Unlock, and Shortcuts is back.

Quotes can be your own. The ones in the pictures come from [Ashes](https://ashes.aroice.in), a memento mori new tab by the same author.

### Tasks

<img src="docs/media/loop-tasks.webp" width="620" alt="Holding a task opens a menu that moves it to tomorrow">

Today and Inbox from Todoist. Tick a task off (you have six seconds to change your mind), tap to open it on the Mac, hold to move it or set its priority, pull down to sync. Optional.

### Music

<img src="docs/media/desk-music.webp" width="620" alt="The phone shows Brand New by Seedhe Maut with the cover of Lunch Break, on a background in the cover's colours">

<img src="docs/media/loop-lyrics.webp" width="620" alt="Lyrics follow the song and a tap on a line jumps there">

The cover, a background in its colours, and lyrics in time with the song. Tap a line to play from there. The page opens by itself when music starts, but not for any video.

### Popups

<img src="docs/media/loop-popup.webp" width="620" alt="A pill says an AI session has finished and opens into a card">

A small pill when an AI coding session finishes or a meeting is about to start. Tap it for the details, swipe it away.

### And from the keyboard

Seven small [Raycast](https://www.raycast.com) scripts turn the phone to the next, the previous or any one page. Add the `raycast` folder under *Raycast Settings > Extensions > Script Commands*, and give them hotkeys.

## Try it without a phone

```sh
git clone https://github.com/Aryan-Techie/phonebox-dekko
cd phonebox-dekko
./dekko demo
```

This opens every page in your browser, with an invented Mac behind it. It needs no phone, no PhoneBox and no settings, and it makes no requests. All pictures on this page show it, with some well-known apps and a favourite song instead of invented ones. The photos are of a real phone on a real desk. An image generator tidied up the desk, and the demo's screens were put in.

## Quick start

You need:

- a Mac with macOS 14 or later (15 for screen recording) and Apple's command line tools: `xcode-select --install`
- [PhoneBox](https://github.com/ersinkoc/phonebox) 0.13 running on the Mac, with your phone connected to it. For Music, PhoneBox needs `nowplaying-cli`: `brew install nowplaying-cli`
- a Chromium browser (Chrome, Brave, Edge, Helium, Vivaldi and others) if you want websites as shortcuts

Then:

```sh
./dekko settings
```

A page opens in your browser. Pick your apps and websites, look at the preview, and press *Apply*: that builds the Mac tools and puts Dekko on the phone.

<img src="docs/media/settings.webp" width="860" alt="The settings page. On the left are the shortcuts with their icons and the settings of the chosen one, on the right is a preview of the phone">

If you prefer a text editor, do the same by hand:

```sh
./dekko install                 # makes ~/.config/dekko/config.json for you to edit
open -t ~/.config/dekko/config.json
./dekko install --dry-run       # says what would change
./dekko install --recommended   # installs, and sets PhoneBox's display to suit
```

The first time you use some buttons macOS asks for permission. [docs/SETUP.md](docs/SETUP.md) says which, why, and how to set up Todoist, meetings and Do Not Disturb.

## Configuration

`./dekko settings` changes everything: add an app or a website, drag them into order, drop a picture on one for a new icon, switch parts on or off. The preview shows it at once; the phone changes when you press *Apply*.

Behind it is one file, `~/.config/dekko/config.json`, which you can edit as well. This is a complete one:

```json
{
  "browsers": ["Google Chrome"],
  "shortcuts": {
    "grid": [
      { "name": "Messages", "app": "Messages" },
      { "name": "Docs", "url": "https://docs.example.com", "glyph": "book" }
    ],
    "dock": [{ "name": "Finder", "app": "Finder" }]
  },
  "tasks": { "enabled": true },
  "meetings": { "enabled": true }
}
```

Sites look best with an icon of their own: save one from [macOSicons](https://macosicons.com) as `Docs.png` in `~/.config/dekko/icons`. `./dekko icons` shows what each shortcut uses.

After a change by hand, run `./dekko install`. Every setting is in [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Privacy

Out of the box one thing leaves your home: when you open the lyrics, the phone asks `lrclib.net` for them by artist, title and length. Everything else that talks to the internet is off until you turn it on. There is no account, no server and no statistics. The phone only ever gets names and small numbers; your links, tokens and commands stay on the Mac. [docs/PRIVACY.md](docs/PRIVACY.md) lists every request.

## What it changes, and how to undo it

Dekko adds pages, shortcuts and rules to PhoneBox, all with ids that start with `dekko-`, and changes no others. It saves a copy of PhoneBox's settings first, and stops if someone else changed them in the meantime. Its own files are in `~/.config/dekko` and `~/.local/share/dekko`, plus up to three LaunchAgents.

```sh
./dekko status      # what is installed and running
./dekko uninstall   # takes all of it out; keeps your config, token and backups
```

`uninstall --purge` deletes those as well.

## Known limits

- **Landscape only.** The pages are drawn for a phone lying on its side.
- **PhoneBox 0.13 only.** Dekko uses PhoneBox's local settings, which can change between versions, so it refuses versions it was not tested with. `--untested` overrides that.
- **Websites need a Chromium browser.** Safari and Firefox cannot be asked for their tabs in the same way.
- **Some monitors have no volume** of their own; macOS cannot change it either.
- **Lyrics** are only as good as [LRCLIB](https://lrclib.net), which people fill in by hand.

[What was tested, and what was not](docs/TESTING.md)

## Questions

**Which phone?** PhoneBox itself runs on Android 5 and later. Dekko was tried on one with Android 10. The pages keep to what a WebView from 2020 (Chromium 80) understands, without heavy effects, so that old phones keep up.

**iPhone or iPad?** Dekko has not been tried there.

**Does it work without Todoist, meetings or Raycast?** Yes. Parts you do not switch on are not installed.

**Why does it build something on my Mac?** The helpers are about 1,000 lines of Swift. Building it where it runs means you can read what you run, and no unsigned download is involved.

**Can I change how it looks?** The pages are plain HTML, CSS and JavaScript in [`pages/`](pages). [docs/DESIGN.md](docs/DESIGN.md) explains the values and the reasons behind them, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) how the parts fit.

**It does not work.** [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)

## Credits

- [PhoneBox](https://github.com/ersinkoc/phonebox) by Ersin Koç and contributors makes all of this possible. The demo contains its widget bridge, under the [MIT licence](demo/prelude-LICENSE.txt).
- Lyrics come from [LRCLIB](https://lrclib.net).
- The app icons and covers in the demo were made with an image generator. They stand for no real app or album. The app icons and the cover of *Lunch Break* (Seedhe Maut) in the pictures belong to their owners; they show what Dekko looks like in use and are not part of it. The lines on the lyrics page are stand-ins, not the words of that song.
- The demo uses [Roboto](https://github.com/googlefonts/roboto-3-classic), under the [Open Font License](demo/roboto-LICENSE.txt).

Dekko is an independent project. It is not affiliated with or endorsed by Apple, PhoneBox, Todoist, Raycast or any app you put on it. Its look takes its cues from iOS; the drawings on its pages are its own.

[MIT licence](LICENSE) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)
