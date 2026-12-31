title: An old phone beside GNOME
tab: GNOME: an old phone as a touch panel for Ubuntu and Fedora
description: Put an old Android phone beside a computer with GNOME, on Ubuntu, Fedora or Debian. It shows which apps run and brings their windows to the front. The one extension it needs, and what that extension may do.
short: The apps of your dash, on a phone you can tap. What to install, and what you allow with it.
answer: Dekko puts your apps, your music and your day on a phone beside the keyboard. Tap an app, and its window comes to the front, also out of the overview. GNOME needs one small extension for that, and asks you before it installs it.
date: 2026-12-27
order: 15
shows: keys
next: stream-deck-linux kde-plasma now-playing
---
## What it does there

- **It knows your windows.** A dot shows what is running. Tap to bring a window to the front, tap again for the one that was there before. Hold to close it.
- **Your apps look like your apps.** The icons are GNOME’s own, or those of the theme you use.
- **Your wallpaper is behind them,** dimmed so that every word stays easy to read. Change it, and the phone changes too.
- **Your music** with its lyrics, the volume, your tasks and your next meeting, and a light that says which app uses the microphone.
- **It rests when you do.** When GNOME says nobody is there, the phone becomes a clock.

![Files, Firefox, Text Editor, Console and other apps on the phone, with a dot under those that run](gnome.webp "GNOME’s own apps, with the icons Dekko takes from them")

## Install it

1. Install [PhoneBox](https://github.com/ersinkoc/phonebox/releases) on the computer and its app on the phone, and connect the two by cable or Wi-Fi.
2. In a terminal:

```
curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
```

3. A page opens in your browser. Pick your apps, put them in order and press Apply.
4. For the dots, add the extension [Window Calls](https://extensions.gnome.org/extension/4724/window-calls/). On that page, or with this line. GNOME asks you first, and it works without signing out:

```
gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Extensions.InstallRemoteExtension window-calls@domandoman.xyz
```

It needs systemd, Python 3.9 or later and `pactl`. For music it uses `playerctl`.

## Why does GNOME need an extension?

GNOME tells other programs nothing about your windows. An app cannot ask what else is open, and it cannot bring another one to the front. That is on purpose: a program you do not trust learns less about you.

Window Calls opens that door. It is a small extension, by somebody else, that many programs use. **With it every program you run can read the titles of your windows, move them and close them.** On X11 that has always been so, and there Dekko needs no extension.

If you would rather keep the door shut, leave it out. Then this is left:

| | Without the extension | With it |
|---|---|---|
| Opens apps and websites | Yes | Yes |
| Music, lyrics, volume, tasks, meetings | Yes | Yes |
| The light for the microphone | Yes | Yes |
| Becomes a clock when you leave | Yes | Yes |
| Dots, to the front, back again, close | No | Yes |

## What was tried

The real GNOME Shell 48 from Debian 13 and 46 from Ubuntu 24.04, with real apps, on a computer without a phone. The extension names GNOME 45 to 51. A whole GNOME desktop with a phone beside it is still missing on [the list of what was tested](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/TESTING.md).

If you put one there, [say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues).
