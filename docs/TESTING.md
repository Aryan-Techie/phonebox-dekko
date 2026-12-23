# What was tested

Dekko says only what was tried. This is the state of version 1.1.0.

## Tested by the test suite

| | How |
|---|---|
| Every page and gesture | In a real Chromium browser with an invented Mac: taps, holds, swipes, the layers, lyrics, tasks, popups, and that hidden pages rest |
| Page sizes | 780×360, and that Shortcuts fits on other shapes up to 1024×768 |
| Installing, installing again, changing, uninstalling | Against a stand-in for PhoneBox, with settings of someone else in it that must stay as they are |
| The settings page | In the browser: adding, renaming, moving, switching, undoing, mistakes, applying. Against its program: other websites, wrong keys and wrong files are refused |
| Version conflicts and untested PhoneBox versions | The same way. Nothing is saved |
| Todoist | Against a stand-in for its API |
| The Mac programs | They build without warnings. The helper reads icons and sends its values to the stand-in |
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

## Not tested yet

- **On a real phone:** the Tasks page, meetings, Do Not Disturb, screen recording, lock, screens off and sleep, and Standby while the Mac is locked.
- **Reading calendars**, which needs a person to give permission.
- **A WebView as old as Chromium 80.** A test looks for features it lacks, but no such phone was used.
- iPhone and iPad, Intel Macs, and macOS versions other than 27.

If you try one of these, an issue that says how it went helps, also when it went well.
