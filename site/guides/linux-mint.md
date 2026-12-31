title: An old phone beside Linux Mint
tab: Linux Mint: an old phone as a touch panel, on Cinnamon, MATE and Xfce
description: Put an old Android phone beside a computer with Linux Mint. It shows which apps run, brings their windows to the front, and wears your wallpaper. Works on Cinnamon, MATE and Xfce, without an applet or extension.
short: Your apps, your wallpaper and your music on a phone you can tap. On Cinnamon, MATE and Xfce, with nothing to add to the desktop.
answer: Dekko puts your apps, your music and your day on a phone beside the keyboard. Tap an app, and its window comes to the front. Linux Mint needs no applet and no extension for that, in any of its three editions.
date: 2027-01-01
order: 16
shows: keys
next: stream-deck-linux now-playing what-to-do
---
## What it does there

- **It knows your windows.** A dot shows what is running. Tap to bring a window to the front, tap again for the one that was there before. Hold to close it.
- **Your apps look like your apps.** The icons are Mint’s own, or those of the theme you use.
- **Your wallpaper is behind them,** dimmed so that every word stays easy to read. Change it, and the phone changes too.
- **Your music** with its lyrics, the volume, your tasks and your next meeting, and a light that says which app uses the microphone.
- **It rests when you do.** Lock the screen or walk away, and the phone becomes a clock.
- **Do Not Disturb with a tap.** The button switches Mint’s own. While it is on, no notification goes to the phone either.

![Mail, Calendar, Writer, GIMP, Files, Firefox and other apps on the phone, before Mint’s wallpaper, with a dot under those that run](linux-mint.webp "Mint’s own apps, icons and wallpaper")

## Install it

1. Install [PhoneBox](https://github.com/ersinkoc/phonebox/releases) on the computer, for Mint the `.deb`, and its app on the phone. Connect the two by cable or Wi-Fi.
2. In a terminal:

```
curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
```

3. A page opens in your browser. Pick your apps, put them in order and press Apply.

For music, sharp icons and the wallpaper add these three:

```
sudo apt install playerctl imagemagick pulseaudio-utils
```

## Why does it work without an extension?

Mint’s desktops run on X11. There every program may ask which windows are open and bring one to the front, as the panel at the bottom of your screen does. That is older and more open than Wayland, where each desktop decides alone what it tells. If you choose Cinnamon’s trial session on Wayland when you sign in, Dekko still opens your apps, but cannot say which are running.

## An old computer and an old phone

Many people choose Mint to keep a good computer going. The phone in the drawer can do the same: it needs Android 5 or later, no SIM card and no account. On the computer Dekko took 0.1 % of one processor core and 30 to 35 MB of memory while it waited for something to happen.

## What was tried

Linux Mint 22.3 with Cinnamon 6.6 and its own apps, on a computer without a phone. A tap opened Firefox, Thunderbird, Files, the terminal, LibreOffice Writer, GIMP and six more, and brought them to the front. Each dot came as soon as the window was there. The wallpaper, Do Not Disturb and the lock screen reached the phone’s side too. The windows, the wallpaper and the lock of MATE 1.26 and Xfce 4.20 were tried the same way, but on Debian, not in Mint’s own editions.

A whole desk with Mint and a phone is still missing on [the list of what was tested](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/TESTING.md).

If you put one there, [say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues).
