title: PhoneBox on a Mac
heading: PhoneBox on a Mac, step by step
tab: PhoneBox on a Mac: open the blocked app, permissions, what is missing
description: How to install PhoneBox on macOS, open it although Apple blocks it, which permissions it asks for and why, where its menu bar icon went, and what works on Windows but not on a Mac. Checked in December 2026.
short: Past the warning, through the permissions, and an honest list of what only works on Windows.
answer: Drag PhoneBox from the .dmg to Applications and open it once. macOS blocks it, because it is not notarized by Apple. Allow it in System Settings, Privacy and Security, Open Anyway. It then lives in the menu bar, without a window, and its settings open in your browser.
date: 2026-12-26
order: 3
shows: keys
next: phonebox old-iphone reminders
---
## Which way to install it

There are two, and one of them is enough.

- **The app.** Take the `.dmg` from [the releases on GitHub](https://github.com/ersinkoc/phonebox/releases/latest): `arm64` for a Mac with Apple silicon, `x64` for one with Intel. [Load it from nowhere else](/guides/phonebox/#where-to-download-it), there are bad copies
- **The script.** One line for the Terminal, in [PhoneBox's own instructions](https://github.com/ersinkoc/phonebox/blob/main/docs/SETUP.md). It also gets `adb` for the cable and offers `nowplaying-cli`, which PhoneBox uses to see the song that plays

If you have used the script and want the app now, stop the first one before you open the second. Otherwise the app only opens the settings of the old one:

```
launchctl unload ~/Library/LaunchAgents/net.oxog.phonebox.agent.plist
```

## macOS does not want to open it

That is expected. Apple has not checked the app, and macOS says so for every app of that kind.

1. Drag it to *Applications* and open it once. Close the warning
2. Open *System Settings*, *Privacy & Security*, and scroll down
3. Click *Open Anyway* beside PhoneBox

The old way, a right click and *Open*, works only up to macOS 14.

Do this only for a file you loaded from GitHub yourself.

## It is open, but where is it?

In the menu bar, as a small phone. PhoneBox has no window and no icon in the Dock. A click there opens the settings, restarts it, or lets it start when you log in. On a MacBook with many icons it may hide behind the notch.

The settings are at `http://127.0.0.1:8765`, in any browser on this Mac.

If you installed it with the script there is no icon at all. The address is the same.

## What it asks for

| macOS asks about | You need it for |
|---|---|
| Accessibility | Keys on the phone that press key combinations, and the trackpad |
| Controlling Music or Spotify | The song that plays |
| Incoming connections | A phone over Wi-Fi, or an iPhone in the browser |

Say no to what you do not use. You find the first two again in *System Settings*, *Privacy & Security*.

If keys stop working after you change from the script to the app, allow *Accessibility* once more. macOS keeps it for each of them on its own.

## What does not work on a Mac

[PhoneBox's own list](https://github.com/ersinkoc/phonebox/blob/main/docs/SETUP.md#what-works-where) is long and honest. The parts people look for:

- The temperature and the power of the processor
- The volume of single apps, the microphone and the choice of the sound output
- The brightness of the screen

The load, the memory, the network, the song, the volume and the trackpad work.

## What Dekko adds on a Mac

[Dekko](/) is our add-on for PhoneBox, and it began on a Mac. Two things from the list above come back with it: it [chooses the sound output](/features/), it [mutes the microphone for all apps](/guides/on-air-light/) and shows which one listens. It also reads [Apple's Reminders](/guides/reminders/) and your calendar, and runs your Shortcuts.

It needs macOS 14. [Try it in the browser](/) or [install it](/#install).

## To stop it, or to get rid of it

*Quit* is in the menu bar. If you used the script, the `launchctl unload` line from above stops it. How to remove it completely is under [Uninstall](https://github.com/ersinkoc/phonebox/blob/main/docs/SETUP.md#uninstall) in its instructions.
