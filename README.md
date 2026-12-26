<p align="center"><img src="docs/media/logo.png" width="76" alt=""></p>

<h1 align="center">Dekko</h1>

<p align="center"><b>Your old phone has a new job: a touch panel for your Mac, Windows or Linux PC.</b></p>

<p align="center">
<a href="https://github.com/Aryan-Techie/phonebox-dekko/stargazers"><img src="https://img.shields.io/github/stars/Aryan-Techie/phonebox-dekko?style=flat&labelColor=2c2c2e&color=ffb648" alt="Stars on GitHub"></a>
<a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/release/Aryan-Techie/phonebox-dekko?label=&color=ffb648" alt="The newest version"></a>
<a href="https://github.com/Aryan-Techie/phonebox-dekko/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Aryan-Techie/phonebox-dekko/test.yml?branch=main&label=tests&labelColor=2c2c2e&color=ffb648" alt="Tests on Mac, Windows and Linux"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ffb648?labelColor=2c2c2e" alt="MIT license"></a>
</p>

<p align="center"><a href="#repository-container-header"><picture>
<source media="(max-width: 767px)" srcset="docs/media/star-phone.svg">
<img src="docs/media/star.svg" width="290" alt="Star it for later. Goes up to the star button">
</picture></a></p>

<p align="center"><i>Part of the <a href="https://aroice.in">AROICE</a> family of tools.</i></p>

<p align="center">
<a href="https://dekko.aroice.in/"><b>Try it</b></a> ·
<a href="docs/media/overview.mp4">Watch</a> ·
<a href="#install">Install</a> ·
<a href="CONTRIBUTING.md">Contributing</a> ·
<a href="docs/PRIVACY.md">Privacy</a>
</p>

<p align="center"><picture>
<source media="(prefers-reduced-motion: reduce)" srcset="docs/media/hero.webp">
<img src="docs/media/loop-desk.webp" width="860" alt="An old Android phone on a small desk stand. It shows app icons and a dock, then the song that is playing, then a clock with the next meetings">
</picture></p>

> “I just set it up on a 7-inch Samsung Galaxy Tab A (SM-T285) that had been lying around, and it's now a control panel for my M1 Pro MacBook. [...] Tap to open and hold to stop feels really natural, and running my own commands from a button is my favourite part.”
> <br>[hello_humen on Reddit](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upo2cfghatg/), about a tablet with Android 7

- **Nothing to buy, nothing to sign up for.** Free, open source, no account, no server, no statistics.
- **Feels like part of the computer.** The icons are your own, a tap answers at once, and it changes by itself when music starts, a meeting is near or you lock the screen.
- **Easy to try, easy to leave.** One line installs it, a page in your browser sets it up, and `dekko uninstall` puts PhoneBox back as it was.

*Dekko* is British slang for a quick look, from the Hindi *dekho*. It is an add-on for [PhoneBox](https://github.com/ersinkoc/phonebox), the open source desk panel that connects the phone to your computer. PhoneBox does the connecting. Dekko brings its own pages, a small helper for your computer, and an installer.

## Install

1. Install [PhoneBox](https://github.com/ersinkoc/phonebox/releases) on your computer. For an Android phone, install its app there as well and connect the two. Take both from GitHub only: PhoneBox's makers warn of a website that uses the name.
2. Get Dekko:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
   ```

   Or with [Homebrew](https://brew.sh): `brew install aryan-techie/tap/dekko`, then `dekko settings`.

   On Windows, in PowerShell:

   ```powershell
   irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex
   ```

3. A page opens in your browser. Pick your apps and websites and press *Apply*.
4. An iPhone, an iPad or anything else with a browser? Press *Add an iPhone or iPad* on the same page, scan the picture and type the code. [What to expect](docs/SETUP.md#an-iphone-an-ipad-or-anything-with-a-browser)

<img src="docs/media/settings.webp" width="860" alt="The settings page. On the left are the shortcuts with their icons and the settings of the chosen one, on the right is a preview of the phone">

|  | Mac | Windows (new, [try it](#known-limits)) | Linux |
|---|---|---|---|
| **Needs** | macOS 14 or later (15 for screen recording) and Apple's command line tools: `xcode-select --install` | Windows 11, or 10 from version 1809 on (1903 for screen recording). No administrator | systemd, Python 3.9 or later, and `pactl` |
| **For Music** | `brew install nowplaying-cli` | Nothing | `playerctl` |
| **Desktops** |  |  | All of it: Hyprland (so [Omarchy](https://omarchy.org) too) and Sway. Made for i3 and niri as well, but not tried there yet. GNOME, KDE and others open apps, but cannot say which are running |
| **Websites as shortcuts** | Safari, or a Chromium browser: Chrome, Brave, Edge, Helium, Vivaldi and others | A Chromium browser, such as Edge | A Chromium browser |

You want to read a script before you run it? Here they are: [for Mac and Linux](install.sh), [for Windows](install.ps1). The first clones this repository into `~/.dekko`, puts a command `dekko` in `~/.local/bin` and opens the settings; you can also clone it yourself and run `./dekko settings`. The second puts Dekko and a Python of its own, checked against python.org's sum, into `%LOCALAPPDATA%\Dekko`, and Dekko into your Start menu.

[docs/SETUP.md](docs/SETUP.md) has the permissions macOS asks for, what Windows and Linux need, and how to set up Todoist, meetings and Do Not Disturb.

## On whatever is in your drawer

<img src="docs/media/devices.webp" width="860" alt="An old iPad on its side with a clock and the next meetings, an iPhone with a home button upright with app icons, and an iPhone with a notch that shows the song that is playing">

An Android phone from 2014 on, an iPhone 6s, an iPad Air 2, or anything newer. Android phones use PhoneBox's app, over the cable or Wi-Fi. iPhones and iPads need no app: they show Dekko in Safari, over Wi-Fi, and fill the screen from the Home Screen. [Look yours up](https://dekko.aroice.in/phones/) to see how large its keys would be.

<img src="docs/media/loop-turn.webp" width="620" alt="A phone turns from its side to upright. The icons line up in three columns with a dock, and the song moves under its cover">

Lying down or standing up: every page has a layout for both.

<img src="docs/media/tablet-music.webp" width="620" alt="The screen of a tablet: the song that plays on the left half, today's tasks and the inbox on the right">

A tablet has room for two pages. Your shortcuts are on one half, and on the other your music, your tasks, your AI agents or the clock. Music has your tasks beside it.

## What is on it

Pages side by side, with two more above and below the second one:

|  | **Controls**<br>swipe down |  |  |
|:---:|:---:|:---:|:---:|
| **Tasks** | **Shortcuts** | **Music** | **Agents** |
|  | **Standby**<br>swipe up |  |  |

Tasks and Agents are there once you switch them on.

### Shortcuts

<img src="docs/media/loop-apps.webp" width="620" alt="Tapping icons opens apps, holding one quits it">

Your apps and websites, with their own icons, read from your computer when you install. Tap to open or bring to the front, tap again to hide it (on Linux: to go back to where you were), hold to quit an app or close a site. A dot shows what is running. On a Mac a website finds its open tab instead of opening another one; on Windows and Linux it has a window of its own.

### Buttons that do something

<img src="docs/media/loop-commands.webp" width="620" alt="Tapping Publish runs a command. A dot shows while it runs, then a green tick">

A tile can run a command of yours, a shortcut from Apple's Shortcuts app, or open a folder. Publish your site, start your dev server, turn the lights on. You see a dot while it runs and a tick or a cross at the end. Hold to stop it.

### Your colours

<img src="docs/media/loop-themes.webp" width="620" alt="The page changes from black to Tokyo Night, Gruvbox, Rosé Pine and Latte">

Black by default. Or Tokyo Night, Catppuccin, Gruvbox, Nord, Rosé Pine, Everforest, Kanagawa, Latte, or a few colours of your own. On Linux the phone wears your desktop's theme: change it in Omarchy, and the phone changes too. pywal works as well. On Windows it follows light, dark and your accent colour.

### Controls

<img src="docs/media/loop-layers.webp" width="620" alt="Swiping down shows the controls, swiping up shows Standby">

Swipe down: volume, sound output, battery, processor, memory, storage and network, Do Not Disturb, screenshot, screen recording, lock, screens off and sleep. Hold *Screenshot* for the folder, hold *Lock* for the screen saver.

<img src="docs/media/loop-volume.webp" width="620" alt="The volume slider follows a finger, then the sound output changes">

### Standby

<img src="docs/media/desk-standby.webp" width="620" alt="The phone shows the time, the weather, the next meetings and a quote by Marcus Aurelius">

<img src="docs/media/loop-standby.webp" width="620" alt="The phone changes to a clock when the computer locks">

Swipe up, or just lock your computer: a clock with the weather, your next meetings with a Join button, what is playing, quotes, and how far the day, month and year have come. Unlock, and Shortcuts is back.

The screen rests when you do: ten minutes after you leave Standby comes by itself, after thirty a nearly dark clock, and the picture moves by a few pixels now and then so that nothing burns in. [Take care of the screen](docs/CONFIGURATION.md#take-care-of-the-screen)

Quotes can be your own. The ones in the pictures come from [Ashes](https://ashes.aroice.in), a memento mori new tab by the same author.

### Microphone and camera light

<img src="docs/media/live.webp" width="620" alt="A red light at the upper edge of the phone says that Meet uses the microphone and the camera">

Red at the edge of every page while an app uses your microphone or camera, with its name. A tap mutes the microphone for every app at once, and the mute ends with the call. The light only asks the system who uses them and never opens them.

### Tasks

<img src="docs/media/loop-tasks.webp" width="620" alt="Holding a task opens a menu that moves it to tomorrow">

From Todoist, from Apple's Reminders, or from your own notes: an Obsidian vault, a Markdown file or a `todo.txt`. Tick a task off (you have six seconds to change your mind), tap to open it on the computer, hold to move it or set its priority. Optional. [Reminders](docs/SETUP.md#tasks-from-apples-reminders), [notes](docs/SETUP.md#tasks-from-your-notes)

<img src="docs/media/loop-split.webp" width="620" alt="A finger drags the bar between Today and Inbox: one list gets wider and the other narrower">

Drag the bar between the two lists to give one of them more room. It stays the way you left it, and two taps make them halves again.

### Music

<img src="docs/media/desk-music.webp" width="620" alt="The phone shows Brand New by Seedhe Maut with the cover of Lunch Break, on a background in the cover's colours">

<img src="docs/media/loop-lyrics.webp" width="620" alt="Lyrics follow the song and a tap on a line jumps there">

The cover, a background in its colours, and lyrics in time with the song. Tap a line to play from there, or drag the bar. The page opens by itself when music starts, but not for films.

### Agents

<img src="docs/media/loop-agents.webp" width="620" alt="A list of AI sessions. One needs an answer and is on top, two work, one is done. Beside it rings show how much of the five hours and the week is used. A tap on the first one, and its window comes up">

Claude Code, Codex and the others, at a glance: which one waits for you, which work and on what, which are done. Tap one and its window comes to the front, in tmux and herdr with the right pane. The rings are your limits. The white mark is the time that has passed, so you see whether the week will last. Optional. [Settings](docs/CONFIGURATION.md#ai-agents)

### Popups

<img src="docs/media/loop-popup.webp" width="620" alt="A pill says an AI session has finished and opens into a card">

A small pill when an AI coding session finishes or needs you, or a meeting is about to start. Tap it for the details, swipe it away.

### And from the keyboard

On a Mac, seven small [Raycast](https://www.raycast.com) scripts turn the phone to the next, the previous or any one page. Add the `raycast` folder under *Raycast Settings > Extensions > Script Commands*, and give them hotkeys.

## Try it first

Open [dekko.aroice.in/try](https://dekko.aroice.in/try/) on your old phone or tablet. It fills the screen and works, with nothing to install.

No phone at hand? [Try it in your browser](https://dekko.aroice.in/), or on your own computer with `dekko demo`. Both show every page with an invented computer behind it, need no phone and no PhoneBox, and make no requests.

All pictures on this page are made with it, with some well-known apps and a favourite song instead of invented ones. The photos are of a real phone on a real desk. An image generator tidied up the desk, and the demo's screens were put in.

## Configuration

`dekko settings` changes everything: add an app or a website, drag them into order, drop a picture on one for a new icon, switch parts on or off. The preview shows it at once; the phone changes when you press *Apply*.

*Show it* on the same page draws a picture of your panel to post or to send, with your icons and your words. Names stay out of it unless you want them, and so does every icon you click. It is drawn on your computer and sent nowhere.

<img src="docs/media/picture.webp" width="420" alt="A phone lies on a light desk, with app icons above it like lit keys. Over it: My old phone has a new job. 8 apps, 6 websites and 1 command, one tap away">

Behind it is one file, `~/.config/dekko/config.json` (on Windows `%APPDATA%\Dekko\config.json`), which you can edit as well. This is a complete one:

```json
{
  "theme": "tokyo-night",
  "browsers": ["Google Chrome"],
  "shortcuts": {
    "grid": [
      { "name": "Messages", "app": "Messages" },
      { "name": "Docs", "url": "https://docs.example.com", "glyph": "book" },
      { "name": "Publish", "run": "cd ~/Projects/site && make publish", "glyph": "rocket" }
    ],
    "dock": [{ "name": "Finder", "app": "Finder" }]
  },
  "tasks": { "enabled": true },
  "meetings": { "enabled": true }
}
```

Sites look best with an icon of their own: save one from [macOSicons](https://macosicons.com) as `Docs.png` in `~/.config/dekko/icons`. `dekko icons` shows what each shortcut uses.

After a change by hand, run `dekko install`; with `--dry-run` it only says what would change. Every setting is in [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Privacy

Out of the box one thing leaves your home: when you open the lyrics, the phone asks `lrclib.net` for them by artist, title and length. Everything else that talks to the internet is off until you turn it on. There is no account, no server and no statistics. The phone gets what it shows, such as names, titles and covers. Your tokens, your commands, the addresses of your shortcuts and the links to your meetings stay on the computer. [docs/PRIVACY.md](docs/PRIVACY.md) lists every request.

## What it changes, and how to undo it

Dekko adds pages, shortcuts and rules to PhoneBox, all with ids that start with `dekko-`, and changes none of yours. Two settings are different: PhoneBox's own page of shortcuts is told to keep showing only yours, and its display gets the look Dekko was made for (black, no page bar, Shortcuts first), unless you untick that when you apply for the first time. Uninstalling puts both back. It saves a copy of PhoneBox's settings first, and stops if someone else changed them in the meantime. Its own files are in `~/.config/dekko` and `~/.local/share/dekko`, plus up to three LaunchAgents or systemd user services, and `~/.dekko` if you used the script. On Windows they are in `%APPDATA%\Dekko` and `%LOCALAPPDATA%\Dekko`, with an entry in your PATH, in the Start menu, among the installed apps and in what starts with Windows. *Settings > Apps > Installed apps* takes Dekko away again as well.

```sh
dekko status      # what is installed and running
dekko update      # says what is new, and brings it after your yes
dekko rollback    # goes back to the version before
dekko uninstall   # takes it out of PhoneBox and off your computer; keeps your config, icons, token and backups
```

Dekko never updates itself. It takes only releases that are signed with its key, and if a new one does not install, the one from before comes back. It can tell you about new versions on its settings page, if you switch that on: [docs/UPDATING.md](docs/UPDATING.md).

`uninstall --purge` deletes those as well. If Dekko came with Homebrew, `brew uninstall dekko` takes away the command afterwards.

## Known limits

- **An iPhone or iPad comes in through the browser,** because PhoneBox has no app for it. It takes Wi-Fi and iOS 15.4 or later, Safari warns once about the certificate, and nothing buzzes when you hold an icon. It was built with the real PhoneBox and Safari's engine, and [somebody paired an iPhone 15](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upyxd8lrvgl/): pages, swiping and the Agents page worked. Nobody has told us about an iPad yet. If you try one, please [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues).
- **PhoneBox 0.13 only.** Dekko uses PhoneBox's local settings, which can change between versions, so it refuses versions it was not tested with. `--untested` overrides that.
- **Not with Firefox.** It opens websites, but no program can ask it for its tabs.
- **Some monitors have no volume** of their own; the computer cannot change it either.
- **Windows is new.** Dekko was tried there on Windows 11 in a virtual machine, with the real PhoneBox and its panel in a browser, and its tests run on a Windows of GitHub's with every change. Nobody has used it on a desk yet, with a phone, a headset and two monitors. If you do, please [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues), also when it goes well.
- **On Linux** Dekko was tried on one laptop with Omarchy and one phone over Wi-Fi. If yours is different, please [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues).
- **Lyrics** are only as good as [LRCLIB](https://lrclib.net), which people fill in by hand.

[What was tested, and what was not](docs/TESTING.md)

## Questions

**Which phone?** An Android phone with Android 5 or later, or an iPhone or iPad with iOS 15.4 or later. [Look up yours](https://dekko.aroice.in/phones/) to see how large the keys would be. Dekko was tried on a phone with Android 10, and by others on [a tablet with Android 7 and an iPhone](docs/TESTING.md#tried-by-others). The pages keep to what a WebView from 2020 (Chromium 80) understands, without heavy effects, so that old phones keep up.

**Upright?** An iPhone, an iPad and any browser follow the way you hold them. For an Android phone choose *Portrait* or *Follow the phone* in PhoneBox, under *Settings > General > Display > Orientation*.

**Does it work without Todoist, meetings or Raycast?** Yes. Parts you do not switch on are not installed, and tasks can come from a plain text file.

**Windows?** Yes, since 1.8.0, and it is looking for people who try it. Everything is there but Apple's own Reminders and Shortcuts. [What is different](docs/SETUP.md#3-on-windows)

**Why does it build something on my Mac?** The helpers are about 1,000 lines of Swift. Building it where it runs means you can read what you run, and no unsigned download is involved. On Windows and Linux they are Python and nothing is built.

**Can I change how it looks?** The pages are plain HTML, CSS and JavaScript in [`pages/`](pages). [docs/DESIGN.md](docs/DESIGN.md) explains the values and the reasons behind them, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) how the parts fit, and [docs/EXTENDING.md](docs/EXTENDING.md) which files a new button or setting needs. [Examples](examples) work as they are.

**Can a coding agent do it for me?** Yes. [AGENTS.md](AGENTS.md) tells it where things are, how to try a deck without touching yours, and what it has to ask you first.

**It does not work.** [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)

## Help it along

- **Star it.** Nothing helps a small project more
- **Tell us how it went** on [your phone and your computer](https://github.com/Aryan-Techie/phonebox-dekko/issues), also when it went well. [What was never tried](docs/TESTING.md#not-tested-yet) is a list, and every line on it is a chance to be the first
- **Show it.** `dekko settings` makes a picture of your panel without the names of your apps

<a href="https://www.star-history.com/?repos=Aryan-Techie%2Fphonebox-dekko&type=date&legend=top-left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=Aryan-Techie/phonebox-dekko&type=date&theme=dark&legend=top-left">
    <img src="https://api.star-history.com/chart?repos=Aryan-Techie/phonebox-dekko&type=date&legend=top-left" width="620" alt="A chart of Dekko's stars on GitHub over time">
  </picture>
</a>

## Credits

- [PhoneBox](https://github.com/ersinkoc/phonebox) by Ersin Koç and contributors makes all of this possible. The demo contains its widget bridge, under the [MIT licence](demo/prelude-LICENSE.txt).
- Lyrics come from [LRCLIB](https://lrclib.net).
- The app icons and covers in the demo were made with an image generator. They stand for no real app or album. The app icons and the cover of *Lunch Break* (Seedhe Maut) in the pictures belong to their owners; they show what Dekko looks like in use and are not part of it. The lines on the lyrics page are stand-ins, not the words of that song.
- The demo uses [Roboto](https://github.com/googlefonts/roboto-3-classic), the website [Anek](https://github.com/EkType/Anek) by Ek Type, both under the Open Font License ([Roboto's](demo/roboto-LICENSE.txt), [Anek's](site/anek-LICENSE.txt)).

Dekko is an independent project. It is not affiliated with or endorsed by Apple, PhoneBox, Todoist, Obsidian, Raycast or any app you put on it. Its look takes its cues from iOS; the drawings on its pages are its own.

[Website](https://dekko.aroice.in) · [Guides](https://dekko.aroice.in/guides/) · [Blog](https://dekko.aroice.in/blog/) · [MIT licence](LICENSE) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
