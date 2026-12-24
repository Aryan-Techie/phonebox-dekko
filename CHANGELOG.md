# Changelog

## 1.3.0 (2026-12-25)

From what people asked for after the first posts.

- **A light for the microphone and camera.** Red at the upper edge of every page while an app uses one, with its name. A tap mutes the microphone for all apps at once, and the mute ends with the call. [Settings](docs/CONFIGURATION.md#microphone-and-camera)
- **The screen rests when you do.** Ten minutes after you leave, Standby comes by itself, and after thirty a dim night clock. Not while something plays or you are in a call. Both times can be changed or turned off
- **Against burn-in:** Standby moves by a few pixels every other minute, and a new setup turns on PhoneBox's pixel shift. [How to take care of the screen](docs/CONFIGURATION.md#take-care-of-the-screen)
- **A new logo,** and a new [website](https://dekko.aroice.in) made of old phones, with one that works in front of them. [Look up yours](https://dekko.aroice.in/phones/) among 91, or read a [guide](https://dekko.aroice.in/guides/)
- Installing fetches 2 MB, not 30
- The demo opens on Controls or Standby on slow computers too

## 1.2.0 (2026-12-24)

**Dekko runs on Linux.** The same pages and nearly everything the Mac has, tried on [Omarchy](https://omarchy.org) with Hyprland, and with Sway. Other desktops open apps and websites, but have no dots. [What it needs](docs/SETUP.md#3-programs-on-linux)

- **Themes** for every page: Tokyo Night, Catppuccin, Gruvbox, Nord, Rosé Pine, Everforest, Kanagawa, Latte, or colours of your own. On Linux the phone wears your desktop's theme and changes with it
- **Shortcuts that do something:** a command of yours, a shortcut from Apple's Shortcuts app, or a file or folder. The phone shows a dot while a command runs and a tick or a cross at the end, and a hold stops it
- **Safari** finds and shows its open tabs as Chrome does, and a new setup starts with the browser you have
- **The progress bar can be moved.** Tap it to jump, drag it to seek
- **One line installs it,** and `dekko update` brings the newest version
- PhoneBox's own page of shortcuts no longer fills with Dekko's. After updating, run `install` once
- Dekko has a logo
- `controls.screenshot` is now `"system"`. `"macos"` still works

## 1.1.0 (2026-12-23)

- `./dekko settings`: a page in your browser that changes every setting, with a live preview of the phone. Pick from the apps on your Mac, add websites, drag to reorder, drop in icons, then press Apply
- Icons of apps that are links on macOS, such as Safari, no longer have an arrow
- `install --dry-run` builds in `~/Library/Caches/dekko` and leaves nothing in the folder of the repository
- The privacy page now says what the copies of PhoneBox's settings hold: no keys, but the addresses of calendars and feeds
- New pictures: photos of a real phone

## 1.0.0 (2026-12-23)

First public version.

- Pages: Shortcuts, Tasks, Music, Mac controls and Standby
- Popups for finished AI sessions, coming meetings and your own scripts
- Mac tools: helper and watcher, meetings, screen recorder
- Your own icons, from a folder
- One config file, checked before anything is installed
- Installer that adds only its own items to PhoneBox, runs twice without a change, and can take everything out
- Demo of every page in a browser
- Raycast scripts for changing pages
- Tested with PhoneBox 0.13.0
