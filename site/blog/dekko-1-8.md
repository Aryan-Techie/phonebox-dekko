title: Dekko 1.8 runs on Windows, and looks for the first desks
heading: Windows, finally. Who goes first?
tab: Dekko 1.8: an old phone as a touch panel, now on Windows
description: Dekko 1.8 brings the touch panel made of an old phone to Windows 11 and 10. One line in PowerShell, no administrator. It has only seen a virtual machine so far, so it needs people who try it.
short: One line in PowerShell, no administrator. It has only seen a virtual machine so far, so it needs you.
answer: What people asked most about Dekko was one word: Windows? From today the answer is yes. It has your apps, your music, your tasks and your colours. What it has not had yet is a real desk, and that is where you come in.
date: 2026-12-25
order: 6
shows: keys
next: dekko-1-4 dekko-1-3 made-of-phones
---
## One line

Open PowerShell, paste, done:

```
irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex
```

It takes a few seconds, asks for no administrator and needs nothing that is not there already. You need [PhoneBox](https://github.com/ersinkoc/phonebox/releases) as well, on the PC and on an Android phone. An iPhone or iPad comes in through its browser. [The guide has every step](/guides/windows/)

Afterwards Dekko is in the Start menu, and among the installed apps when you want it gone.

## Not a port of the look, but of the feel

The pages were easy: they are the same ones. What took the work is everything behind a tap.

- **A tap has to be faster than your hand.** From the tap to the window it takes 0.1 to 0.3 seconds. A list of your apps is kept ready for that, because asking the Start menu for it takes a fifth of a second, and a finger notices
- **Icons are your own,** read from Windows in full size, and a dot tells which app runs
- **Music comes from Windows itself.** Whatever player you use, also a page in the browser, Windows knows the song and its cover
- **It wears your colours.** Switch to dark, and the phone is dark a moment later, with the accent you picked

## What it cannot do yet

Record the screen (it can, [since 1.11](/blog/dekko-1-11/)). Apple's Reminders and Shortcuts stay on the Mac, naturally.

## What nobody has seen

We built it with Windows 11 in a virtual machine: the real PhoneBox, its panel in a browser, every button tapped, the PC restarted, Dekko updated and taken away again. With every change its tests install it on a fresh Windows, in the home folder of a Zoë & Max (Müller), because names like that break things.

None of this is a desk. We have not seen it with a phone in a stand, a headset that comes and goes, two monitors, or a laptop that sleeps in a bag.

So: if you have a PC and a phone in a drawer, be the first. [Tell us how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=it-works.yml), what you use, and what was odd. The light for the microphone and the screen that rests both began as a comment from somebody who tried it.

## Already on a Mac or on Linux?

```
dekko update
```

For you this one is small. When you add an iPhone or iPad, Dekko now also says in the terminal what your system may ask.
