# Changelog

## 1.33.0 (2027-01-02)

- **A week starts on the day it does in your country:** on Sunday in America, India or Brazil, on Saturday in Egypt. In the month on Standby, the ring of the week, and the weeks of the stopwatch. *A week starts on* in `dekko settings` says otherwise
- **A fuller first page on a fresh Linux desktop.** Fedora with KDE had four apps on it, now it has eight. KDE's calculator was looked for under a wrong name

## 1.32.0 (2027-01-01)

- **Linux Mint, Xubuntu, Ubuntu MATE and every other desktop on X11.** Dekko only opened apps there. Now a dot shows which ones run, a tap brings the window to the front, a second tap goes back, and a hold closes it. GNOME on X11 needs no extension for that
- **Your wallpaper behind the pages** on GNOME, KDE Plasma, Cinnamon, MATE, Xfce, LXQt, Hyprland, Sway and niri, as it already was on Omarchy. It is dimmed so that every word stays easy to read, and changes when you change it. It needs ImageMagick or `ffmpeg`. If you would rather have it black as before, choose *Nothing* under *Behind the pages* in `dekko settings`
- **On Windows, too, if you want it:** choose the theme *Desktop* in `dekko settings`, and then *My desktop's wallpaper* under *Behind the pages*
- **Do Not Disturb on KDE Plasma, Cinnamon, MATE and Xfce.** The button was missing on Controls, and messages came to the phone although the computer was silent
- **Do Not Disturb switched at the computer** shows on the phone within six seconds. It took up to a minute
- **Standby did not come when Cinnamon, MATE, Xfce or LXQt locked,** and on niri it never came by itself
- **Lock on Xfce and LXQt** did nothing if your lock program does not listen to logind. It now starts what the desktop's own menu starts, also on Cinnamon and MATE
- **On GNOME an app opened from the phone stayed small** in the overview, which GNOME shows after every login
- **No terminal on the first page** of a new installation on Linux Mint and others
- **The wrong icons** on Cinnamon, MATE, Xfce and KDE, if you had chosen another icon theme there

## 1.31.0 (2026-12-31)

- **Dekko starts in your language.** A new installation takes the language, and 12 or 24 hours, from your computer. So far the phone speaks English, Brazilian Portuguese and Chinese. With any other language it starts in English, but with your clock. If you have Dekko already, nothing changes: it is *Language and dates* in `dekko settings`
- **The installer says how to get what is missing.** A fresh Ubuntu has neither git nor curl, and the installer only named them. Now it has the line for Ubuntu, Debian, Fedora, openSUSE and Arch
- **The music at the upper edge covered words** on Standby and Controls, such as *Up next*, or the date on a phone that stands. Both make room for it now
- **The three facts of your year ran into each other** on a phone that stands

## 1.30.0 (2026-12-31)

- **Allow or deny Claude Code and Codex on the phone.** They ask whether they may run something, and the command comes up on your old phone, over every page, with *Deny* and *Allow*. PhoneBox could do that all along, deep in its settings. Now there are two switches for it in `dekko settings`, under *AI agents*. It needs PhoneBox's Android app; with only an iPhone or iPad no question comes
- **A phone on the cable that nothing happens with.** PhoneBox uses a new phone only after somebody at the computer has said that it is theirs, and the phone itself says only *PC not connected*. `dekko settings` now sees a phone that waits, says what for, and has the button: *Yes, it is mine*
- **Setting it up late in the evening:** from 00:30 to 07:30 PhoneBox shows a dim clock over every page. The three steps say so now, and that a tap brings Dekko back
- **PhoneBox's picture behind the pages:** the settings page always said that it has none, and the preview stayed black. On the phone it was there
- **What a switch had to say was gone after a moment** on the settings page, if the preview was not ready yet

## 1.29.0 (2026-12-31)

- **Three steps from nothing to your phone.** Whoever is new sees them at the top of `dekko settings`: get PhoneBox, press *Apply*, add your phone. The page says which file is yours and what your computer may ask, and ticks each step off by itself. The installer opens it now also when PhoneBox is not there yet
- **On a Mac, Dekko says what music from a browser needs.** PhoneBox hears only the apps Music and Spotify by itself. The Music page stayed empty for everybody else, and nobody told them why
- **A PhoneBox newer than Dekko knows** is no dead end on the settings page any more: it says so and offers to try it
- **A hotkey pressed twice in a row was lost** on a slow phone, while the page was still on its way out
- **A thin rim stood round every page** with PhoneBox's theme *Liquid Glass*

## 1.28.0 (2026-12-30)

- **Your own things to spend time on, without Todoist.** Tap *+ New* on the Stopwatch page, and a small window opens on your computer. Type *Learn guitar*, press Enter, and the time for it runs. The name stays on the phone from then on. Hold it there for another time, or to remove it; its hours stay in your week. Up to fifty names
- **Or none of it.** Behind the three dots, *Names and tasks* switches off the names, the tasks and the question what the time was for. Then there are only the stopwatch and the timer
- **A swipe could stop half way** and leave the page hanging there, when what lay under the finger changed in that moment. Now the page follows the finger to the end

## 1.27.0 (2026-12-30)

- **The timer is one tap now.** Six large tiles: a tap on 15, 25, 45, 60 or 90 starts at once, and the one you used last is green. The sixth is any time you like, on a ruler you drag, and it stays there
- **Say what it was for whenever you like.** Three of your tasks and names stand there, and three dots open the list of all. A tap on one starts for it, with the minutes you gave it last time; hold it for another time. Or just start, and say it while it runs, or at the end. Only then you are asked, and only once
- **Tick a task off when its time is up,** right there, with six seconds to take it back
- **A year at a glance.** *Last 7 days* has an arrow now, and behind it a switch: Week, 12 weeks, and all 52 of them. One can finally see that there is more
- **Settings of the stopwatch on the phone,** behind three dots: the goal for a day, the sound, and whether tasks of today and of the inbox are there
- **In a call, the whole phone is the button.** Hold the red light at the upper edge, and the screen is red as long as your microphone is live and black once it is muted. A tap anywhere does either. It stays for as long as the call, and a swipe up or down puts it away. It is the microphone of your computer: a mute button inside Zoom or Meet is that program's own
- **The phone speaks Chinese,** in simplified characters. Set *Language and dates* to `zh-CN` in `dekko settings`. There is a [Chinese page about Dekko](README.zh-CN.md), too. Nobody who speaks it every day has read either yet: [tell us](https://github.com/Aryan-Techie/phonebox-dekko/issues) what sounds wrong
- **Your week: a tap on a bar did nothing** where the dashed line of the goal crosses it
- **A second press of a hotkey was lost** on a busy phone, in the moment in which one page goes and the next one comes

## 1.26.0 (2026-12-30)

- **A timer beside the stopwatch.** Tap *Timer*, choose 15, 25, 45, 60 or 90 minutes, and it counts down in the same large digits. What is left hangs small at the upper edge of every other page. At zero your computer plays a sound and the phone says so in green, on whatever page it is: go on, take a break of five minutes, start the same again, or be done. Whatever ran counts into the same week. The lengths can be changed in `dekko settings`, and the sound switched off
- **See where your week went.** The seven bars have the colours of what the time went to. Tap them for more: whether it was more or less than the week before, and each day from morning to night. One tap further are twelve weeks, and after the first two of them your longest run of days, your longest time without a break, and the hours in which you get most done
- **A goal for the day.** Say in `dekko settings` how many hours you want to reach. A ring fills through the day, and a line stands over the bars
- **A second press of a hotkey was lost** while a busy phone had not begun to turn the page

## 1.25.0 (2026-12-29)

- **Your music on every page.** While music plays, the song hangs in a small island at the upper edge of every other page, with its cover and moving bars. A tap pauses it or goes on, and the page stays. A hold opens Music. A new song says its name for a moment. Off switch: *Music on every page* in `dekko settings`
- **One island for all of it.** The time of the stopwatch and the light for the microphone hang in the same shape now, instead of side by side
- **Swipes on a busy phone.** A slow drag could open Controls or the clock as if it had been a flick, a quick swipe to the side on them could be lost, and the page could trail behind the finger

## 1.24.1 (2026-12-29)

- **Linux: album covers are back.** Since 1.17.0 the Music page had no cover on computers with ImageMagick, which Omarchy brings along

## 1.24.0 (2026-12-29)

- **Your photo behind the pages.** The picture you choose in PhoneBox, for all pages or for a single one, can now show through Dekko's as well. In `dekko settings`, choose *PhoneBox's picture* under *Behind the pages*. The words stay easy to read, and Music keeps its cover: [A picture behind the pages](docs/CONFIGURATION.md#a-picture-behind-the-pages)
- **A hotkey pressed twice quickly goes two pages.** The second press was often lost, because the phone hears of both at once or is still turning the page
- **`dekko demo` on a touch screen:** a swipe to the right could take the browser back to the site before. Now it only turns the page

## 1.23.0 (2026-12-29)

- **Open the app a message came from.** Tap a message on the phone, and under its text is now a button, *Open Slack*. It brings the app to the front on the computer, or starts it. On Windows and Linux, for the apps your phone may hear from: [Notifications of your apps](docs/CONFIGURATION.md#notifications-of-your-apps)
- **Linux: messages of some apps never came to the phone,** though you had picked them. Apps made with GTK do not say their name, and on GNOME they send their messages in a way of their own: Ghostty, for example, or GNOME's Console. And on KDE some apps in a sandbox speak under the name *System Notifications*. Now all of them come, each under its own name. And if an app gives the name of its program instead, the name your computer shows for it is enough
- **A message without a title** showed only which app it came from. Now its text is there after a tap, or at once if you chose that
- **The first press of a hotkey turns the page at once.** As long as no page of Dekko's was on the phone, PhoneBox counted down from three before it did
- **PhoneBox's own page editor says where to change a page of Dekko's.** There it is a single widget full of code. Its first line now names `dekko settings`
- **`dekko settings`: choose the apps from a list** instead of typing their names, under *Notifications of your apps*
- **`dekko settings` says what to do when PhoneBox does not answer**

## 1.22.0 (2026-12-29)

- **A stopwatch, to see how much time really goes into your work.** Press *Start* when you sit down. The page then has only the time, and on every other page it hangs small at the upper edge. Start it for nothing at all, for a task of today, or for a name of your own, such as Writing. It pauses while the computer is locked or asleep, and goes on when you are back. After that you see today's total and the last seven days. The times are in a file on your computer and nowhere else. Off until you turn it on in `dekko settings`: [Stopwatch](docs/SETUP.md#stopwatch)
- **Two more scripts for Raycast** on a Mac: one shows the stopwatch on the phone, the other starts it, pauses it and lets it go on

## 1.21.0 (2026-12-29)

- **Notifications of your apps on the phone,** on Windows and Linux. What Slack, Telegram or another app says comes up on the phone as well. You choose the apps, and how much shows: only the app, its title with the text after a tap, or everything at once. Off until you turn it on in `dekko settings`, and silent while the computer is locked or on Do Not Disturb: [Notifications of your apps](docs/CONFIGURATION.md#notifications-of-your-apps)

## 1.20.1 (2026-12-28)

- **Faster taps on Windows and Linux.** What a tap does starts about a third sooner: a command of yours after 0.13 seconds instead of 0.21 on our Linux laptop, and after 0.30 instead of 0.46 on Windows 11 in a virtual machine. Opening an app gains as well. A Mac has a helper of its own, and nothing changes there

## 1.20.0 (2026-12-28)

- **Controls and Standby from your other pages too.** Swipe down for Controls and up for the clock on Music, Agents and your further pages of tiles, not only on Shortcuts. Tasks has the clock, and Controls if you want it (see *Refresh* below). Closing one leaves you on the page you were on. A list that can go on scrolling still scrolls first, and lyrics and the volume keep your finger
- **The same hotkey again goes back.** Press the key for Tasks while Tasks is on the phone, and it returns to the page you were on before. The keys for Controls and Standby open them over the page you are on and close them again, where they used to take you to Shortcuts
- **Tasks: one of your projects instead of the inbox.** With Todoist, tap *Inbox* and choose. The project's sections are there as headings, and it stays until you choose another: [Tasks from Todoist](docs/SETUP.md#tasks-from-todoist)
- **Tasks: tap the number beside a title to refresh.** Or pull a list down until the phone buzzes and let go, now with a ring that shows how far. Controls does not open from this page, so the two are never mixed up
- **Tasks: the bar between the lists no longer moves by accident.** Hold it until the buzz, then drag. It holds on a little in the middle. Tapping it twice for halves is gone
- **New: *Refresh* in `dekko settings`.** If you would rather have Controls above Tasks too: *Only with a tap* leaves the swipe down to it, and *Today* refreshes as well
- A task inside another one now comes right after it, also when Todoist sends them in another order

## 1.19.1 (2026-12-28)

- **Weather in Fahrenheit.** If you chose Fahrenheit in PhoneBox, the clock's weather still said Celsius. It now follows PhoneBox's setting. Changed it there later? Press *Apply* in `dekko settings` once
- **How warm the processor is,** under its ring on the Controls page, where PhoneBox can read it. On a Mac that takes Apple silicon and macOS 14

## 1.19.0 (2026-12-28)

- **More pages of tiles.** Up to four beside the first, each with a name and up to twelve tiles: one for editing, one for your servers. A swipe goes from one to the next, small dots show where you are, and the dock of the first page stays, as on the home screen of a phone. A page can have its own dock too, or none. *Add a page* in `dekko settings`, then drop a tile on the page's name to move it there. They lie between Shortcuts and Music, and the hotkeys for the next and the previous page go through them: [More pages of tiles](docs/CONFIGURATION.md#more-pages-of-tiles)
- **The phone speaks Brazilian Portuguese.** Set *Language and dates* to `pt-BR` in `dekko settings`. Another language is one file with about 150 short texts: [how to add yours](pages/words/README.md)
- One, two or three tiles in a row now stand in the middle of the screen instead of on the left
- On the last day but one of a month, Standby said "1 days left"

## 1.18.0 (2026-12-28)

- **Tiles that press keys.** Save, undo, mute the call, whatever your app has a shortcut for: *Keys* in `dekko settings`, then press the combination on your keyboard, or type it, such as `cmd+s`. With commas several are pressed one after another. They go to the app you are working in, on a Mac, Windows and Linux. PhoneBox presses them, so on a Mac you switch it on once under Accessibility, and Linux needs `xdotool`, `wtype` or `ydotool`: [Keys](docs/CONFIGURATION.md#keys). [A page for Ableton Live](examples/decks/ableton.json) is ready to copy. Asked for on Reddit by somebody who makes music with it
- Seven new drawings for tiles: `keyboard` `undo` `redo` `save` `copy` `cut` `join`

## 1.17.1 (2026-12-27)

- **Tasks from notes: a line of code such as `` ```npm install``` `` no longer hides the tasks below it.** Boxes that are only examples inside a block of code stay off the phone, also with four backticks around them or in a quote. Found and fixed by a reader of the code, in [#17](https://github.com/Aryan-Techie/phonebox-dekko/pull/17).

## 1.17.0 (2026-12-27)

- **Linux: the phone wears your wallpaper.** With the theme *Your desktop's*, the picture on your desk lies behind every page but Music, dimmed so that every word stays easy to read: the brighter the picture, the less of it a dark theme lets through. On a tablet one picture goes through both halves. It comes from Omarchy by itself; on any other desktop a link at `~/.config/dekko/wallpaper` does it. It needs ffmpeg or ImageMagick, and *Wallpaper* in `dekko settings` turns it off
- **Linux: a new theme is on the phone at once.** Until now Dekko looked every two seconds. Now the kernel tells it, and the phone has the new colours before Omarchy has finished its own change, on our laptop a quarter of a second before the desktop itself turns

## 1.16.1 (2026-12-27)

Two wishes from hello_humen, who has the Agents page beside them with OpenCode, Claude Code and Copilot:

- **Agents: finished sessions can leave the page.** *Finished sessions leave after* in `dekko settings`, in minutes. OpenCode's stayed for up to three hours, also after you closed them. One that works again comes back, what waits for you never leaves, and an error stays for at least a quarter of an hour. Without the setting all is as before
- **Agents: OpenCode's sessions have the name of their project** instead of the end of an id, such as "2Z8AhR". Hold one to see the id. With *Show OpenCode session titles* on in PhoneBox, their titles are there as before

## 1.16.0 (2026-12-27)

- **GNOME: dots for what runs, and a tap brings it to the front.** As on KDE, Hyprland and Sway: a second tap brings back what was there before, a hold closes the app, and a tap on an AI session shows its window. GNOME tells other programs nothing about windows, so this needs its extension [Window Calls](https://extensions.gnome.org/extension/4724/window-calls/). `dekko install` gives you the line that lets GNOME ask you for it, and it works at once, without signing out. Without the extension Dekko opens apps there, as before
- **GNOME: the phone rests when you leave.** Standby and the dark screen after some time without a touch of keyboard or mouse. This part needs no extension

## 1.15.0 (2026-12-27)

- **KDE: dots for what runs, and a tap brings it to the front.** As on Hyprland and Sway: a second tap brings back what was there before, a hold closes the app, and a tap on an AI session shows its window. For Plasma 6 and 5.27, with nothing to install. Until now Dekko could only open apps there

## 1.14.0 (2026-12-27)

- **Agents: the project and its Git branch beside every session.** Asked for by stivy73 on Reddit: with two checkouts of one project open, "Claude needs you" twice does not say which. A worktree has the name of the repository it belongs to. `main` and `master` are left out unless two sessions work on the same project. The pill says the branch too, and holding a session shows its folder. On a Mac and on Linux; Windows tells no program which folder another one works in
- On a Mac, projects in Documents, Desktop, Downloads or on another disk have no branch until you choose so under *Git branch* in `dekko settings`: macOS would ask you first, and that question should not come out of nowhere. *Not shown* turns branches off
- **Linux: the app's own picture, not its sign in the panel.** KDE's theme has both under one name for Telegram, and the sign is dark: on the phone there was a name and nothing above it. Seen on a photo of Dekko on a phone from 2014

## 1.13.1 (2026-12-27)

What hello_humen found on the first day with the Agents page:

- **With several windows of VS Code, a tap brings the right one to the front.** It used to bring VS Code, with whichever window was last. Now it is the window with the folder the session works in, also in Cursor and other editors made from VS Code. On Windows and Linux the folder's name in a window's title decides, for terminals as well
- **Nuvio on a Mac is known as a player for films.** PhoneBox calls it "desktop", after the last word of its bundle id, so its real name was never looked at. The same goes for other apps with such an id, and for `music.ignore`
- **New: `music.always`,** *Always music* in `dekko settings`. Players that open the Music page whatever they play, for those who like that

## 1.13.0 (2026-12-26)

**A page for your AI agents.** Asked for by hello_humen on Reddit, the first we know of to run Dekko on an Android tablet.

- **Agents, to the right of Music.** Which session of Claude Code, Codex and others waits for you is on top, with what it waits for and for how long. Then those that work and what they do right now, those that are done, and those that rest. The headline alone says enough from across the desk: *Needs you*, *Working*, *All done*
- **What is left of your limits,** next to them: a ring for the five hours, one for the week, for each account. The white mark on a ring is the time that has passed. Below it stands when the limit starts again and whether it lasts: *Plenty left*, *On pace*, or *Full in 4d 1h*
- **Tap a session, and its window comes to the front** on the computer. In Terminal and iTerm also its tab, in tmux and herdr also its pane. Hold it for the model, the last step and how full its context is
- **The pill says when a session needs you,** on every page, and not only when one has finished
- Off until you switch it on in `dekko settings`, under *AI agents*: sessions, limits or both, what is used or what is left, and what to leave out. On a tablet the page can lie beside your shortcuts
- PhoneBox reads all of this on your computer. Dekko asks nobody for it and sends it nowhere but to your phone

Also from that evening with the tablet:

- **Films do not open the Music page.** Players that say they are for videos count as such, Nuvio, Stremio, Plex, Jellyfin, Kodi and mpv by name, and `music.ignore` takes any other
- The first installation says that PhoneBox brings its own new versions by itself, and where to turn that off
- The guide says what helps when the phone does not find the computer after a change of network, and how to get to PhoneBox's own menu

## 1.12.0 (2026-12-26)

- **Tasks: make one list wider.** Between Today and Inbox lies a small bar. Drag it, as between two apps on a phone, and one list grows while the other shrinks. Each keeps at least 28 percent. Near the middle it snaps to halves, and two taps bring the halves back. On a phone that stands, where Today is above Inbox, it moves up and down
- The size stays, also after a restart of the phone or the computer. Dragging the bar never turns the page
- A long project name no longer runs out of its list

## 1.11.4 (2026-12-26)

- **Mute right after moving the volume slider stays muted.** The last level could arrive after the tap and turn the sound back on. On Mac, Windows and Linux, in Controls and in Music
- **The next song starts at its beginning,** also when you jumped in the song before it a moment ago
- After the first installation, and in a line on the settings page, Dekko says where to give it a star. Never on the phone

## 1.11.3 (2026-12-26)

- **The end of a long log stays.** What a command of yours prints is kept up to 5 MB, and beyond that the file was emptied. If the command failed right then, the line that said why was gone. Now the last megabyte stays. Found by our own test, which failed once in forty runs

## 1.11.2 (2026-12-26)

**Lighter on the phone, and quieter while it is away.** Nothing looks different.

- **The phone draws far less while nobody touches it.** Mac controls: the four rings glided anew with every value, so the page drew without a pause. Now only a large change glides, and that takes a twentieth of the work. Music: the progress bar moves once a second and not four times, which is a third of it. Standby with no song playing: a third as well
- **No phone, no work.** Your tasks and calendars are not asked for until one is back, and then they are there within a few seconds. Until now Todoist was asked every half a minute, and every two minutes through the night
- **An answer has to end.** Whatever Dekko asks, PhoneBox, Todoist, a calendar, a cover, the lyrics, now has a deadline and a largest size. One that never ended could hold up the helper on Linux and Windows for good, and on a Mac the requests piled up
- Lyrics that do not come within ten seconds are given up and asked for again later. Before, the page went on looking until the next song
- What a command of yours prints is kept up to 5 MB. One that runs for weeks could fill the disk
- Your Todoist token is sent to Todoist only, also if Todoist should point elsewhere
- **Linux:** a quarter of the load on desktops other than Hyprland, where every two seconds several programs were started to see whether the screen is locked. The helper also rests when nobody is at the computer, on every desktop that says so
- A broken calendar can no longer stop the helper on Linux and Windows for minutes
- On a Mac, a browser that Dekko may not ask for its tabs is mentioned in the log once, and not every four seconds

## 1.11.1 (2026-12-26)

- `dekko rollback` straight after an update really runs the version from before. If both happened within the same second, Python could go on with parts of the newer one
- The website: the headline of the front page no longer shines through behind the word that follows it

## 1.11.0 (2026-12-25)

**Windows records its screen too.** That was the last thing the Mac and Linux could do and Windows could not.

- **The Record button on Windows:** the screen with the window in use, the computer's sound and your voice, in one `.mp4` in *Videos*. Nothing has to be installed for it. Switch it on under *Controls* on the settings page. It needs Windows 11, or 10 from version 1903 on
- While it runs, Windows draws a yellow frame around the screen, the phone counts the time, and its red light names *Dekko Recorder* if the microphone is used. Without a microphone it says so
- Put on headphones in the middle, and the recording goes on with what you hear there
- Signing out or shutting down during a recording saves it first
- On every system: a recording that runs when you uninstall Dekko, or switch the button off, is ended and saved. Before, it went on with no button left to stop it
- The settings page says why it refuses something, also when that was large, such as a picture above 12 MB. Before, the line sometimes closed without a word

## 1.10.0 (2026-12-25)

**New versions come when you say so, and you can go back.** Dekko never changes itself.

- **`dekko update` shows what is new and waits for your yes.** Until now it began at once
- **`dekko rollback`** brings back the version before the last update, with your settings as they are. If a new version does not install, the one from before comes back by itself
- **Only what is signed gets in.** Every release now carries a signature, made with a key that is not on GitHub, and Dekko refuses anything else. On Windows an update no longer runs a script straight from the internet
- **Dekko can tell you** that there is a newer version: a small button on the settings page. It is off until you switch on *Look for new versions*, looks once a day at most and only when you open that page, and says nothing about you. `dekko update --check` and the button *Look for a newer one* look when you ask
- `dekko update`, `install.sh` and `install.ps1` bring the newest release, and no longer whatever is on `main`. [How all of this works](docs/UPDATING.md)
- **Easier to extend, for people and for coding agents:** [AGENTS.md](AGENTS.md), [what goes where](docs/EXTENDING.md), [schemas](docs/schemas) of the settings, of a popup and of a release, and [examples](examples) that work as they are
- Who said yes to a PhoneBox that Dekko was not tested with (`--untested`) is not asked again for that version
- If the first install is interrupted, the same line finishes it. Before, it said that all was well and nothing worked
- `dekko check` says whether your `config.json`, or a copy of it, is right. `dekko demo --config` shows a deck before you use it. `dekko status --json` is for scripts
- Windows: if a new version does not start at all, the installer puts the one from before back. A rare crash in the background program is gone

To get this version, `dekko update` still works the old way: it begins at once. The next one asks.

## 1.9.0 (2026-12-25)

**A tablet shows two pages at once.** Phones stay exactly as they are.

- **Your shortcuts on one half,** and on the other your music while it plays, your tasks, or the clock. A sideways swipe on that half goes on to the next. A minute after the music has stopped, your tasks are back, and what you swiped to yourself stays
- **Music has your tasks beside it,** with the lyrics as well
- Lying, the halves are left and right. Standing, they are above and below
- A list you pull or scroll there moves by itself. Controls and Standby still come over the whole screen, from a swipe on the icons
- `tablet.beside` in the settings chooses what comes first, or switches it off. The settings page shows your panel on a tablet: press *On a tablet* under the preview

## 1.8.1 (2026-12-25)

- The picture of your panel: a key with a letter on it glows in its own colour, not in a paler one
- When the phone's clock is set back while a song plays, the song's bar and its time stay where they belong
- "Copy it" says that the browser may ask first, instead of saying nothing
- The words on the blue buttons of the settings page are easier to read
- The website is new, with one real phone whose screen works: [dekko.aroice.in](https://dekko.aroice.in), and [how it is made](https://dekko.aroice.in/blog/one-real-phone/)

## 1.8.0 (2026-12-25)

**Dekko runs on Windows.** It is new there, and looking for people who try it.

- **One line in PowerShell** installs it, without an administrator: `irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex`. It is in the Start menu and among the installed apps afterwards, like any other app
- Apps with their own icons and dots, websites in windows of their own, folders, commands, tasks, music, volume and sound outputs, Do Not Disturb, screenshot, lock, the light for microphone and camera, Standby when you lock or leave. The phone follows Windows' light or dark mode and your accent colour. Not there yet: recording the screen
- [What is different on Windows](docs/SETUP.md#3-on-windows), and [what was tried](docs/TESTING.md)
- `dekko pair` and the settings page say what the system may ask when a device is added
- A microphone you muted from the phone gets its sound back also when the phone went away during the call, when the headset was unplugged in between, and when you uninstall Dekko
- With two people signed in on one computer, Dekko talks only to the PhoneBox of the one it runs for
- A `todo.txt` made by Windows PowerShell can be read and ticked

## 1.7.0 (2026-12-25)

- **Tasks from Apple's Reminders,** on a Mac. What is due and what has no date is on the phone, with the colours of your lists. A tick completes it, a hold moves it to another day at the same time, and its alarm moves along. [How to](https://dekko.aroice.in/guides/reminders/)
- **Homebrew:** `brew install aryan-techie/tap/dekko`. `dekko update` knows when Dekko came that way
- A release can be downloaded as half a megabyte: without the website, its pictures and the tests

## 1.6.0 (2026-12-25)

- **A picture of your panel.** On the settings page, *Show it* draws your phone with your own icons above it, ready to post or to send. The names are left out unless you want them, and so is every icon you click. It is drawn on your computer and sent nowhere

## 1.5.0 (2026-12-25)

- **Tasks from your own notes.** The Tasks page now also reads the open boxes of an Obsidian vault, a Markdown file or a `todo.txt`: no account, no network. A tick on the phone ticks the line in the file. Dates, priorities, repeats and the global filter work as in Obsidian's Tasks plugin
- The settings page offers the vaults Obsidian knows
- The phone says so when Todoist refuses the token or the notes are not where they were. Before, only a log knew
- On the website: [the guide to notes](https://dekko.aroice.in/guides/obsidian/)

## 1.4.1 (2026-12-25)

- Standby stays when you lock the computer or walk away right after a hotkey closed a page. Before, it could be gone again after half a second
- `dekko demo` and the preview on the settings page are a third smaller
- On the website: [a CV for your old phone](https://dekko.aroice.in/cv/), as a picture to keep, and a front page that needs a third of the data

## 1.4.0 (2026-12-25)

**Your old iPhone or iPad can be the panel.** No Android phone needed any more.

- **iPhone, iPad, or anything with a browser.** Press *Add an iPhone or iPad* on the settings page, or run `dekko pair`: scan the picture, type the code, done. It turns on PhoneBox's panel for browsers after asking you, and uninstalling closes it again. It needs iOS 15.4 or later, so an iPhone 6s will do. [How to](docs/SETUP.md#an-iphone-an-ipad-or-anything-with-a-browser)
- **Upright.** Every page has a second layout for a screen that stands. Browsers follow the way you hold the device; for PhoneBox's Android app choose *Portrait* or *Follow the phone* in its settings
- **Tablets** use their whole screen, with larger icons and words
- The pages keep clear of a notch, a status bar and the line at the bottom
- `dekko status` and the settings page say what is connected, and the watcher counts browsers as well as phones: before, values stopped when only a browser was there
- Music has the same soft backdrop in Safari as in Chrome
- On the [website](https://dekko.aroice.in) 31 iPhones and iPads have [a page of their own](https://dekko.aroice.in/phones/), there are guides for an [old iPhone](https://dekko.aroice.in/guides/old-iphone/) and an [old iPad](https://dekko.aroice.in/guides/old-ipad/), and the phone that works stands up when you scroll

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
