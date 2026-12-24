# Troubleshooting

Start with `./dekko status`. It says what is installed, what runs, and the last thing that went wrong.

**"PhoneBox does not answer"**
PhoneBox is not running, or uses another port. Set `phonebox` in the config to the address its settings page has.

**The settings page "has lost its program"**
It ends when you press Ctrl-C, and about three minutes after the page was closed. Run `./dekko settings` again. What you had not applied is gone.

**"PhoneBox's settings changed while Dekko was reading them"**
Another window or tool saved in the same second. Nothing was changed. Run the command again.

**"This is PhoneBox 0.14"**
Dekko does not know that version yet. Look for a newer Dekko, or try `./dekko install --untested`; a copy of your settings is saved first.

**Dekko is installed, but the phone looks the same**
In PhoneBox, *Settings > Phones* can give a phone a choice of pages. Add Dekko's pages to it.

**A tap does nothing**
Try it on the computer: `~/.local/share/dekko/bin/dekko-mac open mail` (`dekko-linux` on Linux), with the shortcut's name in small letters. If that works on a Mac, it is a permission: *System Settings > Privacy & Security > Automation > PhoneBox*.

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
`./dekko status` shows whether the token was refused. If so, run `./dekko token` again.

**No meetings**
On Linux, look whether PhoneBox's own Agenda shows them. On a Mac, allow *Dekko Meetings* under *Privacy & Security > Calendars*, then run `./dekko install`. With `calendars` set, the names have to be the ones the Calendar app shows.

**Do Not Disturb never shows "On"**
The shortcut needs its last two steps, see [SETUP.md](SETUP.md#do-not-disturb).

**The volume does not move**
Some monitors and interfaces have no volume macOS can change.

**The recording is silent or black**
Allow *Dekko Recorder* under *Screen & System Audio Recording* and *Microphone*. Films from some streaming services stay black for every recorder.

**A swipe up or down does nothing**
In PhoneBox's settings, *Shortcuts* has to be a page of Dekko's. A widget added to that page takes the swipes that start on it.

**PhoneBox is gone from this computer, Dekko is not**
`./dekko uninstall --without-phonebox` stops and deletes Dekko's own programs.

**Back to the start**
`./dekko uninstall`, then `./dekko install`. To put back all of PhoneBox's settings as they were at some moment, use a file from `~/.config/dekko/backups`.
