title: An old phone beside KDE Plasma
tab: KDE Plasma: an old phone as a touch panel, beside KDE Connect
description: Put an old Android phone beside a computer with KDE Plasma 6 or 5.27. It shows which apps run and brings their windows to the front. How that differs from KDE Connect, and what to install.
short: Your apps with KDE’s own icons, and a tap brings the window. How it goes together with KDE Connect.
answer: KDE Connect joins the phone in your pocket to your computer. Dekko is for the one in the drawer: it stays on the desk and shows your apps, your music and your day. Tap an app, and its window comes to the front.
date: 2026-12-27
updated: 2027-01-02
order: 14
shows: keys
next: stream-deck-linux omarchy now-playing
---
## What it does there

- **It knows your windows.** A dot shows what is running. Tap to bring a window to the front, tap again for the one that was there before. Hold to close it.
- **Your apps look like your apps.** The icons come from your icon theme.
- **Your wallpaper is behind them,** dimmed so that every word stays easy to read. Change it, and the phone changes too.
- **Your music** with its lyrics, the volume, your tasks and your next meeting, and a light that says which app uses the microphone.
- **It rests when you do.** When Plasma says nobody is there, the phone becomes a clock.
- **Do Not Disturb with a tap.** The button switches Plasma’s own. While it is on, no notification goes to the phone either.

![Firefox, Dolphin, Kate, Konsole and other apps on the phone, with a dot under those that run](kde.webp "KDE’s own apps, with the icons Dekko takes from its theme")

## Does KDE Connect not do that already?

KDE Connect does a lot, and it is the better choice for the phone you carry. By [its own list](https://userbase.kde.org/KDEConnect) it shares files, the clipboard and notifications, answers text messages, controls the music and slides, and turns the phone into a touchpad. It also runs commands you have set up.

Dekko shares no files and no messages. It is a panel, for a phone that nobody carries any more:

| | KDE Connect | Dekko |
|---|---|---|
| Files, clipboard, notifications, text messages | Yes | No |
| The phone as touchpad and keyboard | Yes | No |
| Runs your own commands | Yes | Yes |
| Music | Yes | Yes, with lyrics |
| Shows which apps run, and brings a window to the front | Not in its list | Yes |
| Tasks and the next meeting | Not in its list | Yes |
| By cable | It uses the network or Bluetooth | Yes, or by Wi-Fi |

So use both: KDE Connect on the phone you carry, Dekko on the old one.

## Install it

1. Install [PhoneBox](https://github.com/ersinkoc/phonebox/releases) on the computer and its app on the phone, and connect the two by cable or Wi-Fi. For Fedora and openSUSE take the file that ends in `.rpm`, for Kubuntu, KDE neon and Debian the one in `.deb`.
2. In a terminal:

```
curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
```

3. A page opens in your browser. Pick your apps, put them in order and press Apply.

It needs systemd, Python 3.9 or later and `pactl`. For music it uses `playerctl`.

## How it asks Plasma

KDE’s window manager answers no questions about windows, but it runs small scripts. Dekko hands it one over D-Bus, and the script calls back with the list. So there is no extension to install and nothing to switch on. [The details](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/ARCHITECTURE.md)

## What was tried

Fedora 45 with its KDE edition and Plasma 6.8, and NixOS with the same Plasma, each as a whole virtual computer: installing, opening and closing apps, the lock, Do Not Disturb, and a new start. The window manager of Plasma 6.3 and of 5.27 with real apps besides. A real desk with Plasma and a phone beside it is still missing on [the list of what was tested](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/TESTING.md). If that is yours, [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues).

If you put one there, [say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues).
