title: Stream Deck on Linux: what works, with one and without
heading: Stream Deck on Linux
tab: Stream Deck on Linux: OpenDeck, StreamController, or an old phone
description: Elgato has no Stream Deck program for Linux. OpenDeck and StreamController take its place. What each can do on Hyprland, Sway, GNOME and KDE, and four ways to use an old phone when you have no Stream Deck.
short: Two good programs for the real one, and what an old phone can do on Hyprland, Sway, GNOME and KDE.
answer: Elgato offers its program for Windows and macOS only, but you do not need it. With a Stream Deck, take OpenDeck for its many plugins or StreamController for pages that follow the window. Without one, an old phone does it: Tacto for a grid of keys, Dekko for your apps, music and tasks.
date: 2026-12-26
order: 6
shows: keys
next: stream-deck omarchy now-playing
---
## With a Stream Deck

| | Best at | How it stands |
|---|---|---|
| [OpenDeck](https://github.com/nekename/OpenDeck) | Runs most of the plugins made for Elgato's own program, those for Windows through Wine | New versions all the time, the last one from 26 December 2026 |
| [StreamController](https://github.com/StreamController/StreamController) | Changes its page with the window in front. Has a store with its own plugins | Its makers still call it a beta |
| [streamdeck-linux-gui](https://github.com/streamdeck-linux-gui/streamdeck-linux-gui) | Simple keys | Only repaired, nothing new. Its makers send you to the two above |
| [Companion](https://companion.free/) | Studios and stages | New version in December 2026 |

All four are free.

**OpenDeck** is in Arch's own packages, so on Arch and Omarchy it is one line:

```
sudo pacman -S opendeck
```

Elsewhere take the `.deb` or `.rpm` from its page, or [Flathub](https://flathub.org/apps/me.amankhanna.opendeck). Its makers advise against the AppImage.

**StreamController** comes from [Flathub](https://flathub.org/apps/com.core447.StreamController). Pages that follow the window work on Hyprland, Sway and every X11 desktop. GNOME needs its extension for that, KDE needs `kdotool`.

## If the computer does not see it

Most likely the rules are missing that let a program without administrator rights talk to the device. The packages bring them along, Flatpak cannot. OpenDeck's page [has the file](https://github.com/nekename/OpenDeck#installation). Copy it to `/etc/udev/rules.d/`, then:

```
sudo udevadm control --reload-rules && sudo udevadm trigger
```

Pull the cable out and put it back in.

## Without one: an old phone

| | On Linux | Free part | Full version |
|---|---|---|---|
| [Stream Deck Mobile](https://www.elgato.com/us/en/s/stream-deck-mobile) | No, it needs Elgato's program on Windows or macOS | | |
| [Tacto](https://tacto.live/) with OpenDeck | Yes | 6 keys | 24.99 dollars once or 1.49 a month |
| [Touch Portal](https://touch-portal.com/) | A beta, made for Ubuntu | 2 pages of 8 keys | 13.99 dollars once |
| [Macro Deck](https://macro-deck.app/) | Yes | Everything in the browser | 8.99 dollars once for its app |
| [Dekko](/) | Yes | Everything | |

Prices from December 2026.

The first four give you a grid that you fill yourself, and that is right if you want key combinations, scenes or macros. A tile of Dekko can press a key combination too, but it always presses the same one.

[Dekko](/features/) starts from the other side. It finds your apps and their icons when you install it, shows the song with its lyrics, your tasks and the volume, and is a clock when you lock. It is open source and sits on top of [PhoneBox](/guides/phonebox/).

## It depends on your desktop

| | Opens apps | Shows what runs, brings it to the front |
|---|---|---|
| Hyprland, and with it [Omarchy](/guides/omarchy/) | Yes | Yes |
| Sway | Yes | Yes |
| [KDE Plasma](/guides/kde-plasma/) 5.27 and 6 | Yes | Yes |
| niri | Yes | Yes |
| Cinnamon ([Linux Mint](/guides/linux-mint/)), MATE, Xfce, i3 and others on X11 | Yes | Yes |
| [GNOME](/guides/gnome/) from 45 on | Yes | Yes, with a small extension |
| Others on Wayland | Yes | No, they let no other program do it |

That is Dekko's table. On Omarchy the phone also wears your theme, and with pywal its colours.

It needs systemd, Python 3.9 or later and `pactl`, and `playerctl` for the music. We tried it on one laptop with Omarchy, and with each of the others by itself, without a phone. If yours is different, [tell us how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues).

[Try the phone here first](/), then [install it](/#install).
