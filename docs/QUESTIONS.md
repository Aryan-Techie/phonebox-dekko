# Questions and limits

**Which phone?** An Android phone with Android 5 or later, or an iPhone or iPad with iOS 15.4 or later. [Look up yours](https://dekko.aroice.in/phones/) to see how large the keys would be. Dekko was tried on a phone with Android 10, and by others on [a tablet with Android 7 and an iPhone](TESTING.md#tried-by-others). The pages keep to what a WebView from 2020 (Chromium 80) understands, without heavy effects, so that old phones keep up.

**Upright?** An iPhone, an iPad and any browser follow the way you hold them. For an Android phone choose *Portrait* or *Follow the phone* in PhoneBox, under *Settings > General > Display > Orientation*.

**Always on a cable: what about the battery?** It ages fastest when it is full and warm. Stop it at 80 percent if the phone can do that, or let PhoneBox's *Battery care* switch a smart plug. If the back or the screen lifts, stop: such a phone belongs neither on a cable nor on a desk. [How to do it, phone by phone](https://dekko.aroice.in/guides/plugged-in/)

**Will the screen burn in?** Dekko lets it rest: ten minutes after you leave comes the clock, after thirty a nearly dark screen, and the picture moves by a few pixels now and then. [Take care of the screen](CONFIGURATION.md#take-care-of-the-screen)

**Does it work without Todoist, meetings or Raycast?** Yes. Parts you do not switch on are not installed, and tasks can come from a plain text file.

**Windows?** Yes, since 1.8.0, and it is looking for people who try it. Everything is there but Apple's own Reminders and Shortcuts. [What is different](SETUP.md#3-on-windows)

**Why does it build something on my Mac?** The helpers are about 1,000 lines of Swift. Building it where it runs means you can read what you run, and no unsigned download is involved. On Windows and Linux they are Python and nothing is built.

**Can I change how it looks?** The pages are plain HTML, CSS and JavaScript in [`pages/`](../pages). [docs/DESIGN.md](DESIGN.md) explains the values and the reasons behind them, [docs/ARCHITECTURE.md](ARCHITECTURE.md) how the parts fit, and [docs/EXTENDING.md](EXTENDING.md) which files a new button or setting needs. [Examples](../examples) work as they are.

**Can a coding agent do it for me?** Yes. [AGENTS.md](../AGENTS.md) tells it where things are, how to try a deck without touching yours, and what it has to ask you first.

**It does not work.** [docs/TROUBLESHOOTING.md](TROUBLESHOOTING.md)

## Known limits

- **An iPhone or iPad comes in through the browser,** because PhoneBox has no app for it. It takes Wi-Fi and iOS 15.4 or later, Safari warns once about the certificate, and nothing buzzes when you hold an icon. It was built with the real PhoneBox and Safari's engine, and [somebody paired an iPhone 15](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upyxd8lrvgl/): pages, swiping and the Agents page worked. Somebody else uses it on an iPad Pro. If you try yours, please [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues).
- **PhoneBox 0.13 only.** Dekko uses PhoneBox's local settings, which can change between versions, so it asks before it goes into a version it was not tested with. In a terminal `--untested` is the yes.
- **Not with Firefox.** It opens websites, but no program can ask it for its tabs.
- **Some monitors have no volume** of their own; the computer cannot change it either.
- **Windows** is not the system Dekko's maker works on. It was tried on Windows 11 in a virtual machine, with the real PhoneBox and its panel in a browser, and its tests run on a Windows of GitHub's with every change. [A reader uses it](TESTING.md#tried-by-others) with Windows 11 and an iPad Pro. Nobody has told us yet about a headset and two monitors. If you use it, please [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues), also when it goes well.
- **On Linux** Dekko was tried on one laptop with Omarchy and one phone over Wi-Fi, and with KDE, GNOME, Cinnamon, MATE, Xfce, niri and others by themselves, without a phone. If yours is different, please [say how it goes](https://github.com/Aryan-Techie/phonebox-dekko/issues).
- **Lyrics** are only as good as [LRCLIB](https://lrclib.net), which people fill in by hand.

[What was tested, and what was not](TESTING.md)
