title: An old phone as a macro pad
tab: Turn an old phone into a macro pad for keyboard shortcuts, free
description: Use the phone in your drawer as a macro pad: big labelled keys for undo, mute, screenshots or a whole DAW, on a Mac, Windows and Linux. How to set it up, shortcuts worth a key, and when a real macro pad is better.
short: Keyboard shortcuts as big labelled keys on a phone, which ones are worth it, and when to buy the real thing.
answer: Yes, that works, for nothing and in a few minutes. Dekko puts tiles on an old phone that press key combinations on your computer: one, or several after another. What it cannot give you is a key you feel. If you press without looking, buy a real macro pad.
date: 2026-12-28
order: 4
shows: keys
next: stream-deck record-screen microphone
---
## Why bother

You know the shortcuts you use every day. A key of its own is for the others: the one with three fingers, the one that is different in every program, the one you look up again each month. On a phone it has a name and a picture, so there is nothing to remember.

![A page of tiles for Ableton Live: Play, Record, Click, Loop, Quantize, Split and more, with Undo, Redo, Save and Export below](keys.webp "A whole page for one program, here Ableton Live")

## Set it up

1. [Install Dekko](/#install). It is free and open source, and it runs on top of [PhoneBox](/guides/phonebox/), which is free too.
2. Open `dekko settings`, add a tile and choose *Keys*.
3. Click *Press them* and press the combination on your keyboard. Or type it: `cmd+shift+5`.
4. Give it a name and a picture, and press *Apply*.

![The settings of one tile: its name Save, its keys cmd+s and a button Press them](settings-keys.webp)

With commas between them, keys are pressed one after another, up to 20: `cmd+a, cmd+c` selects everything and copies it.

**What your computer wants first.** On a Mac you allow PhoneBoxAgent once, in System Settings under Privacy & Security, Accessibility. Windows needs nothing. Linux needs a small program for it, and `dekko install` says which one: `xdotool`, `wtype` or `ydotool`. The [documentation](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/CONFIGURATION.md#keys) has the details.

## Shortcuts worth a key

| | Mac | Windows |
|---|---|---|
| Take a picture of the screen | `cmd+shift+5` | `win+shift+s` |
| Film the screen | `cmd+shift+5` | `win+shift+r` |
| Speak instead of typing | | `win+h` |
| Mute yourself in Teams | `cmd+shift+m` | `ctrl+shift+m` |
| Mute yourself in any app that supports it | | `win+alt+k` |
| Everything you copied | | `win+v` |
| Search all files in VS Code | `cmd+shift+f` | `ctrl+shift+f` |

They are from the lists of [Apple](https://support.apple.com/en-us/102650), [Microsoft](https://support.microsoft.com/en-us/windows/keyboard-shortcuts-in-windows-dcc61a57-8ff0-cffe-9796-cb9706c75eec), [Teams](https://support.microsoft.com/en-us/office/keyboard-shortcuts-for-microsoft-teams-2e8e2a70-e8d8-4a19-949b-4c36dd5292d2) and [VS Code](https://code.visualstudio.com/docs/reference/default-keybindings), as of December 2026.

Two things need no shortcut at all. While an app listens, the phone has a red edge, and [a tap there](/guides/microphone/) mutes the microphone for every app at once. And to open a program, [its icon](/guides/stream-deck/) is enough: a tap brings it to the front.

**A whole page for one program** is ready for [Ableton Live](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/examples/decks/ableton.json). Copy it and change it for yours, or put its tiles on [a further page](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/CONFIGURATION.md#more-pages-of-tiles) beside your apps.

**Keys that nobody has.** Many programs let you choose your own shortcuts. Give them `f13` to `f20`: few keyboards have those keys, so hardly anything else uses them, and your phone can press them.

## Where the keys go

To the app in front, as if you had pressed them yourself. That has two sides. The phone is no keyboard and takes no focus away, so the tile works in the window you are in. But a tile for Teams only does something while Teams is in front.

And a tile always presses the same keys. It does not change by itself when you go from one program to the next. Give each program a page of its own instead: up to four beside the first one, a swipe apart. You can mix what is on them: apps, sites, commands and keys side by side.

![A thumb swipes from the apps to a page of tiles for editing and on to one for servers. The dock stays, and a tap on Tests runs them](loop-pages.webp "The dock stays, and dots show where you are")

## When to buy a real one

A macro pad has keys you feel. If you cut video with your eyes on the picture, or hit mute in the dark, that is worth the money. Adafruit's [MacroPad](https://www.adafruit.com/product/5128) has 12 keys and a knob for 49.95 dollars as a kit, and was sold out when we looked in December 2026. A [Stream Deck](/guides/stream-deck/) has pictures on its keys and starts at 59.99.

A phone is the better one if you want names and pictures, if you change your mind often, or if you want to know first whether you would use such a thing at all. The rest of the day it shows [your song](/guides/now-playing/), your tasks and a clock.

What we tried ourselves: Dekko's keys on Linux. On a Mac and on Windows, PhoneBox presses them the same way as its own, and we have not pressed them there by hand. If one does something odd, [tell us](https://github.com/Aryan-Techie/phonebox-dekko/issues).

[Try the tiles in the browser](/), or [look up your phone](/phones/).
