# Troubleshooting

Start with `./dekko status`. It says what is installed, what runs, and the last thing that went wrong.

**"PhoneBox does not answer"**
PhoneBox is not running, or uses another port. Set `phonebox` in the config to the address its settings page has.

**The settings page "has lost its program"**
It ends when you press Ctrl-C, and about three minutes after the page was closed. Run `./dekko settings` again. What you had not applied is gone.

**"The PhoneBox that answers here belongs to somebody else"**
Two people are signed in on this computer, and PhoneBox can run for only one of them at a time. Quit it there, then start yours. Until then Dekko sends nothing: the phone on the desk may be the other's.

**"PhoneBox's settings changed while Dekko was reading them"**
Another window or tool saved in the same second. Nothing was changed. Run the command again.

**"This is PhoneBox 0.14"**
Dekko does not know that version yet. Look for a newer Dekko, or press *Try it* on the settings page, or `./dekko install --untested` in a terminal; a copy of your settings is saved first.

**The phone hangs on the cable and says "PC not connected"**
It takes two yeses. The phone asks whether this computer may use it: unlock it and tap *Allow*. For that, *USB debugging* has to be on in its developer options. Then PhoneBox asks on the computer whether the phone is yours: press *Yes, it is mine* in `./dekko settings`, under *On your phone*, or *Trust* in PhoneBox's own settings. Some cables only charge: try another one.

**Dekko is installed, but the phone looks the same**
In PhoneBox, *Settings > Phones* can give a phone a choice of pages. Add Dekko's pages to it.

**A page made in PhoneBox stays empty, and `dekko settings` does not show it**
That page is PhoneBox's own, and Dekko leaves it alone. For a second page of tiles, press *Add a page* in `./dekko settings`, under *Shortcuts*. If the button is not there, run `./dekko update` first. The empty page can be deleted in PhoneBox.

**PhoneBox has a photo behind its pages, but Dekko's stay black**
Open `./dekko settings` and choose *PhoneBox's picture* under *Behind the pages*, then *Apply*. Music keeps its cover.

**The iPhone or iPad cannot open the address**
Both have to be in the same network, and guest networks often keep devices apart. A VPN on either one can be in the way. On a Mac, *System Settings > Network > Firewall* has to let *PhoneBox* accept connections. On Windows, *PhoneBoxAgent* has to be ticked in *Windows Security > Firewall & network protection > Allow an app through firewall*, and Windows asks for that only once. If Dekko names a second address, try that.

**Safari says "This Connection Is Not Private"**
It is right that it does not know the certificate: PhoneBox made it itself. *Show Details*, *visit this website*. If it asks again and again, or the page on the Home Screen stays empty, use [Tailscale](SETUP.md#an-iphone-an-ipad-or-anything-with-a-browser).

**A yellow line on an old iPhone or iPad speaks of an "Outdated WebView"**
PhoneBox says so on iOS 15. Close it: Dekko's pages do not need the newer one.

**The iPhone or iPad goes dark**
*Settings > Display & Brightness > Auto-Lock > Never*. In Low Power Mode it goes dark all the same.

**A tap does nothing**
Try it on the computer: `~/.local/share/dekko/bin/dekko-mac open mail` (`dekko-linux` on Linux), with the shortcut's name in small letters. On Windows, in PowerShell: `& (gi "$env:LOCALAPPDATA\Dekko\python-*\python.exe") -m dekko_helper open mail`. If that works on a Mac, it is a permission: *System Settings > Privacy & Security > Automation > PhoneBox*.

**A command shows a cross**
`~/.local/share/dekko/state/run-<name>.log` has what it printed. A program that is found in your terminal but not here is on the path only in `~/.zshrc` or `~/.bashrc`, which are read by terminals alone. Name its full path, or move that line to `~/.zprofile` or `~/.profile`.

**An app opens but does not hide**
Allow PhoneBox to control *System Events* in the same place.

**A site opens a new tab each time**
Its address changes to another site or path after it loads. Set `match` to a part that stays, such as `"docs.example.com"`.

**Dots for sites do not light up**
Allow *dekko-mac* to control your browser, under *Automation*.

**No dots on Linux, and a second tap opens a second window**
Your desktop does not say which windows are open. [Which ones do](SETUP.md#3-programs-on-linux).

**The phone does not follow the desktop's theme**
`theme` has to be `"desktop"`, and Dekko has to know where your theme is: [Themes](CONFIGURATION.md#themes).

**No song, or only from the Music app and Spotify**
On a Mac `brew install nowplaying-cli`, on Linux the package `playerctl`. Then restart PhoneBox.

**Music does not open by itself**
It opens for music apps, and in a browser for music sites. A video on YouTube does not count.

**Tasks stay empty**
With Todoist: `./dekko status` shows whether the token was refused. If so, run `./dekko token` again.

With Apple's Reminders: allow *Dekko Reminders* under *Privacy & Security > Reminders*, then run `./dekko install`. If you named lists, the names have to be the ones Reminders shows.

**No meetings**
On Linux, look whether PhoneBox's own Agenda shows them. On a Mac, allow *Dekko Meetings* under *Privacy & Security > Calendars*, then run `./dekko install`. With `calendars` set, the names have to be the ones the Calendar app shows.

**Do Not Disturb never shows "On"**
The shortcut needs its last two steps, see [SETUP.md](SETUP.md#do-not-disturb).

**The volume does not move**
Some monitors and interfaces have no volume macOS can change.

**The recording is silent or black**
Allow *Dekko Recorder* under *Screen & System Audio Recording* and *Microphone*. Films from some streaming services stay black for every recorder.

On Windows, if your voice is missing: *Settings > Privacy & security > Microphone > Let desktop apps access your microphone*. The phone says *no mic* while it records without one. If nothing is recorded at all, `%LOCALAPPDATA%\Dekko\data\state\recorder.log` says why.

**A swipe up or down does nothing**
On Tasks a swipe down refreshes instead of opening Controls, unless [`tasks.refresh`](CONFIGURATION.md#parts-you-can-switch-on) is `"tap"`. A list that can go on scrolling does that first: start beside it, or go to its end. Lyrics and the volume keep the finger too. In PhoneBox's settings, the page has to be one of Dekko's, and a widget added to it takes the swipes that start on it.

**PhoneBox is gone from this computer, Dekko is not**
`./dekko uninstall --without-phonebox` stops and deletes Dekko's own programs.

**Back to the start**
`./dekko uninstall`, then `./dekko install`. To put back all of PhoneBox's settings as they were at some moment, use a file from `~/.config/dekko/backups`.
