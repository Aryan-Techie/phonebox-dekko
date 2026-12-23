# What was tested

Dekko says only what was tried. This is the state of version 1.0.0.

## Tested by the test suite

| | How |
|---|---|
| Every page and gesture | In a real Chromium browser with an invented Mac: taps, holds, swipes, the layers, lyrics, tasks, popups, and that hidden pages rest |
| Page sizes | 780×360, and that Shortcuts fits on other shapes up to 1024×768 |
| Installing, installing again, changing, uninstalling | Against a stand-in for PhoneBox, with settings of someone else in it that must stay as they are |
| Version conflicts and untested PhoneBox versions | The same way. Nothing is saved |
| Todoist | Against a stand-in for its API |
| The Mac programs | They build without warnings. The helper reads icons and sends its values to the stand-in |
| Python 3.9 | The version that comes with Apple's tools |

## Not tested yet

- **This version on a real phone.** The pages were rewritten for this release. An earlier, private version of the same design ran with PhoneBox 0.13.0, its phone app 0.12.0 and Android 10.
- **This version's installer on a PhoneBox in daily use.**
- **The buttons that act on the Mac**, in this version: opening, hiding and quitting apps, browser tabs, changing volume and output, lock, sleep and screen recording. Automated tests do not press them, since they would act on the Mac they run on.
- **Reading calendars**, which needs a person to give permission.
- **A WebView as old as Chromium 80.** A test looks for features it lacks, but no such phone was used.
- iPhone and iPad, Intel Macs, and macOS versions other than 27.

If you try one of these, an issue that says how it went helps, also when it went well.
