title: How to use an old phone as a touch panel for a Windows PC
heading: A second life beside a Windows PC
tab: Old phone as a touch panel for a Windows PC, free
description: Dekko turns an old Android phone, iPhone or iPad into a touch panel for Windows 11 and 10: apps, music, tasks, volume and a clock beside the keyboard. One line installs it, without an administrator.
short: Your apps, music, tasks and volume, on the phone from your drawer. One line, no administrator.
answer: Yes, an old phone can be the touch panel of a Windows PC. Dekko puts your apps, the song that plays, your tasks, the volume and a clock on it. It is free, needs no administrator, and an old iPhone or iPad will do as well as an Android phone. It is new on Windows, so tell us how it goes.
date: 2026-12-25
order: 3
shows: keys
next: what-to-do stream-deck old-iphone
---
## Three steps

1. Install [PhoneBox](https://github.com/ersinkoc/phonebox/releases), the open source desk panel Dekko runs on, and its app on an Android phone. Take both from GitHub only
2. Open PowerShell from the Start menu and paste this line:

```
irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex
```

3. A page opens in your browser. Pick your apps and websites and press *Apply*. An iPhone or iPad joins on the same page, with a code

It takes a few seconds and never asks for an administrator. Nothing else has to be there first, no Python and no Git. [Read the script](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/install.ps1) before you run it, if you like to know what you run.

## What it does there

- **Apps** with their own icons and a dot when they run. Tap to open one or bring it to the front, tap again and it goes back to the taskbar, hold to close it
- **Websites** in a window of their own, with Edge, Chrome or any other Chromium browser
- **Buttons** that run a command and tell you with a tick or a cross how it ended
- **Music** from any player that Windows knows, also from a page in the browser: cover, lyrics, the bar to drag
- **Volume, sound outputs, Do Not Disturb, the Snipping Tool, lock**
- **Record:** one tap films the screen with its sound and your voice, the next one saves it. [How that compares](/guides/record-screen/)
- **Tasks** from Todoist, or from your notes: an Obsidian vault, a Markdown file, a `todo.txt`
- **A clock** when you lock the PC or walk away, and a red light while an app uses the microphone or camera
- **Your colours,** and your wallpaper if you like. The phone follows light and dark, with the accent colour you chose. For the picture choose the theme *Desktop* and *My desktop’s wallpaper* under *Behind the pages*

## What we have not seen

Every kind of desk. Dekko was tried on Windows 11 in a virtual machine, with the real PhoneBox and its panel in a browser, and with every change its tests run on a Windows of GitHub's. [A reader uses it on a real one](https://www.reddit.com/r/IMadeThis/comments/1ytvduo/comment/19us2jr1kn2sl/), with Windows 11 and an iPad Pro. Nobody has told us yet about a headset and two monitors. [If you do, say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=it-works.yml), also when it went well.

## If the iPhone does not connect

Windows' firewall asks once whether networks may access PhoneBox. Press *Allow*. After a *Cancel* it never asks again: then open *Windows Security*, *Firewall & network protection*, *Allow an app through firewall*, and tick *PhoneBoxAgent*.

## Taking it away again

*Settings*, *Apps*, *Installed apps*, *Dekko*, *Uninstall*. PhoneBox is then as it was before, and only your own settings file stays.
