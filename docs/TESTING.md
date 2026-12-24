# What was tested

Dekko says only what was tried. This is the state of version 1.2.0.

## Tested by the test suite

| | How |
|---|---|
| Every page and gesture | In a real Chromium browser with an invented computer: taps, holds, swipes, the layers, themes, lyrics, seeking, tasks, popups, how commands end, and that hidden pages rest |
| Page sizes | 780×360, and that Shortcuts fits on other shapes up to 1024×768 |
| Installing, installing again, changing, uninstalling | Against a stand-in for PhoneBox, with settings of someone else in it that must stay as they are |
| The settings page | In the browser: adding, renaming, moving, switching, undoing, mistakes, applying. Against its program: other websites, wrong keys and wrong files are refused |
| Version conflicts and untested PhoneBox versions | The same way. Nothing is saved |
| Todoist | Against a stand-in for its API |
| The Mac programs | They build without warnings. The helper reads icons, sends its values to the stand-in, and runs and stops commands |
| The Linux programs | Against stand-ins for Hyprland, the sound server and the desktop's tools: opening, showing, closing, sound, locking, themes, meetings, commands, and that the watcher hears of changes and asks for little |
| The website | In Chromium with every run. Once by hand in the engines of Safari and Firefox, as wide as a computer and as a phone: the demo's taps, swipes and lyrics |
| `install.sh` and `update` | With a repository of their own: from nothing, again, with news, and with files the user changed |
| Python 3.9 | The version that comes with Apple's tools |

## Tried by hand

Version 1.0.0, once, on macOS 27 with PhoneBox 0.13.0 in daily use and a phone with Android 10 (1080×2340, WebView 160):

| | |
|---|---|
| Installing with `--recommended`, a second time without a change, and `uninstall --purge` | PhoneBox's settings were the same afterwards as before, compared value by value |
| Shortcuts | Opening, hiding, showing again and quitting apps, with the dot. Opening a site, bringing its tab to the front, closing that tab and no other |
| Mac controls | Volume, mute, sound output, opening the screenshot tool |
| Music | Title, times, pause and play, lyrics in time, a jump to a line |
| Standby and popups | Clock, weather, month and song; a popup from a push |
| Swiping | Half of the frames took 13 ms or less, 8 % came late |

Version 1.2.0, once, on a laptop with Omarchy 4 (Hyprland 0.57, Lua config) and PhoneBox 0.13.0. The phone was PhoneBox's own panel in a Chromium browser, touched through real touch events:

| | |
|---|---|
| Installing, again without a change, and uninstalling | Nothing of Dekko's was left in PhoneBox, and its own page of shortcuts showed the same as before |
| Shortcuts | Apps, an app for the terminal, and websites in windows of their own: opening, to the front, back to the window before, closing. All of them survived a restart of PhoneBox |
| Commands | One that works, one that fails, and a small web server switched on, kept through a restart of PhoneBox, and switched off by a hold |
| Controls | Volume, sound output, Do Not Disturb, a recording with sound. The screenshot tool was started, not used |
| Music | Opens by itself, cover, next, pause, seeking on the bar |
| Theme | The desktop's theme changed and the phone followed within seconds |
| Meetings | A public calendar, read through PhoneBox |
| Load of the watcher | 0.4 % of one core, 27 MB |

The same laptop once more with a real phone, an OPPO CPH1823 with Android 10, paired with PhoneBox over Wi-Fi: apps, a website, a command that works, one that fails and a server, each opened by a tap and ended by a hold, with their dots, ticks and crosses; the Music page with seeking, the next song and lyrics; Controls with volume and Do Not Disturb; Standby. The phone wore the desktop's theme.

Safari on macOS 27, with two tabs: opening, finding the open tab, to the Dock and back, closing that tab and no other.

Sway 1.12, on a screen that exists only in memory: hearing of windows, to the front, back, closing.

## Not tested yet

- **On Linux:** a phone on the cable, locking, sleep, screens off, joining a meeting, i3, niri, and desktops such as GNOME and KDE. The Tasks page runs the same program as on a Mac.
- **On a real phone:** the Tasks page, meetings, screen recording, lock, screens off and sleep, and Standby while the Mac is locked.
- **Reading calendars**, which needs a person to give permission.
- **A WebView as old as Chromium 80.** A test looks for features it lacks, but no such phone was used.
- iPhone and iPad, Intel Macs, and macOS versions other than 27.

If you try one of these, an issue that says how it went helps, also when it went well.
