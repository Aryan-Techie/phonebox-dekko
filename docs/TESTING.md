# What was tested

Dekko says only what was tried. This is the state of version 1.33.0.

## Tested by the test suite

| | How |
|---|---|
| Every page and gesture | In a real Chromium browser with an invented computer: taps, holds, swipes, the layers, themes, lyrics, seeking, tasks, AI sessions and limits, popups, how commands end, and that hidden pages rest |
| Screens of every shape | Eight sizes from 320×568 to 1024×1366, each lying and standing, a phone in every language Dekko speaks, and four iPhones and an iPad with their notch, status bar and home bar: that nothing sticks out of the screen or its card. On tablets also the two halves: each page in them, swiping there, that music comes and goes, that a list keeps the finger that pulls it, and that the bar between the lists turns no page. These run in Chromium and in Safari's engine (WebKit) |
| Installing, installing again, changing, uninstalling | Against a stand-in for PhoneBox, with settings of someone else in it that must stay as they are |
| The settings page | In the browser: adding, renaming, moving, switching, undoing, mistakes, applying, the picture of the panel, and pairing an iPhone from the first question to "is paired". Against its program: other websites, wrong keys and wrong files are refused |
| `dekko pair` | Against a stand-in for PhoneBox: the question, turning on, the QR code, a device that comes, one that does not, a port that is taken, and that uninstalling closes what was opened |
| Version conflicts and untested PhoneBox versions | The same way. Nothing is saved |
| Todoist | Against a stand-in for its API |
| The bar between the lists | Its size went through a real PhoneBox 0.13 on Linux and was still there after PhoneBox had been restarted. Dragging it was tried in browsers, not yet on a real phone |
| Tasks from notes | Against files made for it: what counts as a task, daily notes, filters, dates, priorities, repeats, and that a change touches one line and nothing else. The marks were compared with the source code of Obsidian's Tasks plugin. In Obsidian itself nobody has tried it yet |
| Tasks from Reminders | With reminders the test makes up: what is shown, moves, priorities, alarms and time zones |
| The stopwatch and the timer | Their sums, with whole days made up for it: zero to the second however late somebody looks, five minutes more, again, a break, pauses, midnight, a short lock and a long one, sleep, a clock that is set back, and nobody there for three hours. Its file, when another program holds it, has written it anew or left nonsense in it. The page and the small time, in a browser: starting, pausing, finishing and taking that back, zero on the page one sees and on the next one, a tap on each kind of tile, the ruler, a name said before, while it runs and after the end, a task ticked off and taken back, your week, a day in it, the twelve weeks, the year and the facts, also with nothing to say yet, the settings on the phone, a new name typed, taken back on either side, typed twice, too late and too often, a name removed, an answer that never comes, and that the phone stays on the page while a session is open. A Mac of GitHub's locks its screen for real, and Dekko has to notice |
| The Mac programs | They build without warnings. The helper reads icons, sends its values to the stand-in, and runs and stops commands |
| The Linux programs | Against stand-ins for Hyprland, the sound server and the desktop's tools: opening, showing, closing, sound, locking, themes, meetings, commands, and that the watcher hears of changes and asks for little |
| Recording on Windows | A film from tap to tap: that it has a picture and a sound track of the same length, 30 pictures a second and none out of order, and that uninstalling saves one that runs. Where the Windows it runs on has no screen or no encoder, this is left out and says so |
| Windows | On a Windows of GitHub's: `install.ps1` from nothing, in a home folder with spaces, an umlaut, an `&` and brackets in its name; the settings page; what PhoneBox starts when something is tapped; commands, tasks from notes, opening and closing an app; the update; and that uninstalling leaves nothing but the config. Tasks, notes, the config and the pages' builder run there as well |
| The website | In Chromium with every run: that the phone follows the text, taps with a mouse, taps and swipes with a finger, that scrolling on a phone moves the text only and that everything a finger presses is 44 pixels high, what the wall says, sound, the search for a phone, words that nothing covers in seven sizes of window, pages without a script, less motion for those who ask for it, and every link, title and picture of all pages. With a checker for accessibility (axe) on every page, by hand. Once by hand in Firefox and in the WebKit that macOS has for Safari. Not on a real phone |
| `install.sh`, `update` and `rollback` | With a repository, a Homebrew and releases of their own: from nothing, again, a yes, a no and no answer, going back and forward again, a release that does not install, also after one that did, the internet going away in the middle, a first install that was interrupted, files, commits and a branch of the user's, and PhoneBox that does not answer or is newer than Dekko knows. Refused: a changed `release.json`, files from Homebrew that are not the signed ones, somebody else's key, a tag that was moved, an older version, another version than the one shown. On a Windows of GitHub's also a changed archive and a version that does not start. From GitHub itself: 1.10.0 to 1.11.0, back, and forward again, on a Mac |
| The signature | With the examples of the standard (RFC 8032), and against OpenSSH in both directions. An old and a new key together |
| Making a release | `tools/release.py` in a repository of its own, and a tag on the wrong commit |
| Looking for new versions | That nobody is asked while it is off, not twice a day while it is on, and that the request holds nothing about the user |
| Schemas and examples | The schema of the settings and the program accept and refuse the same, every example is built into pages, and every file and command that AGENTS.md and the docs name is there |
| Answers that do not end | PhoneBox, Todoist and a calendar that send a byte now and then, send without an end, or stop in the middle: nothing hangs, piles up or fills the memory. Lyrics that never come are given up |
| Rest | That a page nobody touches changes once a second at most, a paused song not at all, and that without a phone neither Todoist nor the song is asked for |
| Python 3.9 | The version that comes with Apple's tools |

## Tried by others

| Who | On what | What they said |
|---|---|---|
| [hello_humen](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upo2cfghatg/) | Samsung Galaxy Tab A 7" (SM-T285) with Android 7.1.2 (LineageOS 14.1), 1.5 GB of memory and WebView 91, on an M1 Pro MacBook with macOS 26 and PhoneBox 0.13, over the cable and Wi-Fi | Opening apps and sites, commands of their own, Controls with the volume, Standby, and Music with pause and play all worked, lying and standing. 100 to 120 MB of memory, almost no load when idle, no crash in one evening. PhoneBox's graphics were set to *Safe*, for the old Mali chip. Not tried on that evening: the skip buttons, and a full day |
| [hello_humen](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19uqtpof9ecqp/) | The same tablet in daily use, with OpenCode beside Claude Code, before Dekko 1.16.1 | OpenCode's sessions are on Agents, and the limits of Claude, OpenCode Go and GitHub Copilot fit on the 7 inches together. The skip buttons work. The battery died overnight; once charged and switched on, the tablet connected by itself. What they missed became 1.16.1 |
| [hello_humen](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upyxd8lrvgl/) | An iPhone 15 with iOS 27.2.1, in Safari over Wi-Fi, with Dekko 1.13.0 and 1.13.1 and the same Mac | Pairing and swiping between pages worked. Shortcuts, Music and Agents were looked through, and Agents [showed both sessions of Claude Code](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upv9yejs0lh/) with the right state, project and time. The very bottom of PhoneBox's own pages is behind Safari's toolbar |
| [hello_humen](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upyxd8lrvgl/) | Dekko 1.13.1, two windows of VS Code with a session of Claude Code in each, and Nuvio | A tap on a session brought up the right window every time. With Nuvio in *Always music* it opens the Music page |
| [hello_humen](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19uq0bm1abhtv/) | PhoneBox 0.13.1 on the Mac and on the tablet, with Dekko 1.13.1 | Runs fine so far |
| [charkwu](https://www.threads.com/@charkwu/post/DhcACNAl7Bz) | A Sony Xperia Z3 from 2014, on a computer with Debian 13 and KDE, before Dekko 1.14.0 | The page with the apps [is on the photo](https://www.threads.com/@charkwu/post/DhcACNAl7Bz). Telegram had no picture there, which 1.14.0 put right |
| [YogurtclosetUnique19](https://www.reddit.com/r/IMadeThis/comments/1ytvduo/comment/19urqepy1di3l/) | An iPad Pro 11-inch (M5), on a computer with Windows 11 | Got it working and likes it, [here it is](https://www.reddit.com/r/IMadeThis/comments/1ytvduo/comment/19us2jr1kn2sl/). When Spotify is opened, the computer's own monitor goes black for a second and a half. [Others have that without Dekko](https://community.spotify.com/forum/en/discussion/7428456/monitor-going-black-when-spotify-opens), so we take it to be Spotify's. A picture of their own behind Shortcuts, Music and Controls, which they had asked for, [works](https://www.reddit.com/r/IMadeThis/comments/1ytvduo/comment/19uxlm78rjq3o/) |

Yours is missing? [Say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues), also when it went well.

## Tried by hand

Version 1.33.0, the day a week starts with. In the browser with the days of America, Britain and Brazil, on the phone's page, in the twelve weeks and the year of the stopwatch, and in the clock from a file, there in Safari's engine too. Which country starts when comes from Unicode's tables. Not on a real phone.

Version 1.33.0, the first page on a fresh Fedora 45 with KDE: eight apps of its own with their icons, where 1.32.0 had found four.

Fedora 45 with KDE, as its KDE edition comes: Plasma 6.8 on Wayland, SELinux on, in a virtual computer. PhoneBox 0.13.11 from its RPM, then Dekko 1.32.0 with the one line of the README, which had nothing to complain about. The settings page opened in Firefox with Fedora's icons and wallpaper. With a stand-in for the phone, all seven apps opened and had their dot within a second, a tap brought Gwenview to the front and back, a hold closed it; volume, Do Not Disturb, the screenshot and the lock did what they say, and after a new start of the computer everything was there again. Not with a phone, and not its red light.

The clock from a file (dekko.aroice.in/clock). Downloaded as somebody in America would, then brought into the real PhoneBox 0.13.11 on Linux, without Dekko, with its own *Import* button. It asked its two questions as the page says, and after *Save* the clock was there: in a browser as large as a phone and a tablet, and in PhoneBox's own Android app on a virtual phone with Android 14, with the weather, the month and a song that played. In Safari's engine the file is made and works as well, on screens as small as an iPhone's. Not on a real phone, and not on a real iPhone.

Version 1.32.0, the wallpaper of Windows. On Windows 11 in a virtual machine, with the real PhoneBox 0.13.11 and the installed Dekko: its first picture, two others of Windows' own and a plain colour. Each reached PhoneBox within 1 to 4 s, the picture made ready in about 0.2 s, and looking whether it is still the same takes 0.1 ms. Photographs of two pages before three of them, dark and light, were looked at. Not tried: a slide show, the picture of the day, several screens, Windows 10.

Version 1.32.0, Linux Mint. In the container Linux Mint publishes for 22.3, with Cinnamon 6.6 and Mint's own apps: the first page Dekko makes there, a tap on each of its twelve apps, from Thunderbird to GIMP (the tap took 0.1 s, the dot came with the window after 0.3 to 4.7 s, and the window was in front), Do Not Disturb there and back, its wallpaper and another one, the lock and its end, and its icons. That found a terminal Mint's menu hides, and that Dekko took the icons from GNOME's setting where Cinnamon, MATE, Xfce and KDE have one of their own.

Version 1.32.0, the desktop's wallpaper behind the pages. In the same containers, with the real settings of GNOME 48, Cinnamon 6.4, MATE 1.26, Xfce 4.20, LXQt and Plasma 6.3.6 and 5.27.5: the picture they come with where there was one, one of ours with a space and an umlaut in its name, on GNOME and Plasma also the one for dark windows. It was found in under 20 ms, and a look when nothing changed takes 0.3 ms. An installed Dekko had sent the new one after 1 s on Cinnamon and MATE, and after 7 s on Xfce, which writes a change down that late. Photographs of four pages before four of these pictures were looked at. On Sway 1.12, whose wallpaper swaybg shows, and with swww's successor awww a change was seen after 4 to 10 s; asking takes 2.5 ms, every 10 s. With hyprpaper 0.8.5 Dekko found the picture of its settings, and another one that `hyprctl` had it show, in 8 ms; how 0.7 answers was read in its source. Not tried: slide shows, several screens with different pictures, Budgie.

Version 1.32.0, whole computers. Six virtual ones with NixOS 26.11, each with systemd, a login and a desktop of its own: Xfce, LXQt, MATE and Cinnamon on X11, KDE Plasma 6.8 and GNOME 51 on Wayland, and a stand-in for PhoneBox. Dekko was installed there, and two apps were opened by a tap: the tap with its dot took 0.2 to 0.8 s. After a new start of the computer Dekko runs before the desktop does and found it up to ten seconds after the login; after logging out and in again it went on with the new session. The *Lock* button and the end of the lock were heard each time, and on the four with X11 also screens that were switched off and on. On Plasma and GNOME a window was also brought to the front and closed, Do Not Disturb switched on and off, and the wallpaper arrived. GNOME 51 needs Window Calls 22 from GNOME's website; NixOS brings 21, which does not run there. That is how three faults were found: Dekko kept the keys of the session before when the next one had others, and with xscreensaver 6.15 it took the window that asks for the password for the end of the lock, and on GNOME an app opened from the phone stayed small in the overview, which is there after every login. Not tried there: PhoneBox itself, which has no package for NixOS, a phone, and a second login on Plasma and GNOME.

Version 1.32.0, the desktops on X11, and niri. In containers on the Linux laptop, each with its real window manager and real apps (Mousepad, Thunar, Galculator, Pluma, Xfce's terminal, Chromium with two websites): Cinnamon 6.4, MATE 1.26, Xfce 4.20, Openbox, i3 4.24, GNOME 48 on X11 without its extension, and niri 26.12. Everywhere: what is open, to the front, back to the window before, closing, a window made small (not on i3 and niri), and that it says when nobody has touched anything. Pictures of Cinnamon, MATE and Xfce show the window that was tapped in front. On Cinnamon, MATE and Xfce an installed Dekko ran with its watcher and a stand-in for PhoneBox: each tap took 0.06 to 0.17 s and its dot came within 0.8 s, the lock of their own screen savers was heard within 2 s, and so was its end; the watcher took 0.1 % of a core and 29 MB. That is how four faults were found that no stand-in had shown: on niri nobody was ever away, Xfce hides its first window, a website without a path was taken for the browser, and i3 does not say which program a window belongs to. Dekko's own *Lock* button locked Cinnamon, MATE, Xfce and LXQt with xscreensaver; the phone knew within 1 s, and again when the lock had ended. Without a screen saver that runs, MATE's and Xfce's commands say so, and Dekko asks logind instead; that part needs a login manager and was tried with stand-ins only. Not tried: recording the screen on niri, and a desk with a phone.

Version 1.32.0, Do Not Disturb on more Linux desktops. In containers on the Linux laptop, each with the real program that shows the notifications: Plasma 6.3.6 and 5.27.5, Cinnamon 6.4, MATE 1.26 and Xfce (its notifications 0.9.7). On Cinnamon, MATE and Xfce a message came up on the screen, after a tap none did, and after the next tap they came again. Plasma said itself, after every tap, whether it is silent; its popups were not looked at. There an installed Dekko ran with its watcher and a stand-in for PhoneBox. While Plasma was silent, no message went to the phone, whichever side had switched it. Nobody has used it at a desk yet. Switched at the computer, the button on the phone followed after six seconds at most, on both Plasmas and on Windows 11 in a virtual machine with PhoneBox 0.13.11.

PhoneBox 0.13.11, with Dekko 1.31.0, on the evening it came out. In its own Android app on a virtual phone every page came up, and Standby and Controls made room for the music; in a browser the stopwatch ran, with names typed on the computer, and its themes *Liquid Glass* and *Tiles* were looked at; on Windows 11 in a virtual machine the update of PhoneBox under a running Dekko, and the switches for Claude Code and Codex. The stand-in's answers to thirteen questions were laid beside its own.

Version 1.31.0, the language of the computer. A new installation was asked for its language and clock on a Mac with macOS 27, on Windows 11 in a virtual machine, also with its clock set to 24 hours for a moment, and on Linux with the system's data for American, Indian and British English, German, Portuguese and Chinese, and with an American computer that writes the time as Germans do. The settings page itself is English. On a Mac or a Windows that is set to Portuguese or Chinese nobody has tried it yet.

Version 1.31.0, `install.sh` as a newcomer. In fresh containers of Ubuntu 24.04, Debian 12, Fedora 41, openSUSE Tumbleweed and Arch: the installer named what was missing, exactly the line it gave was run, and the installer again. Then Dekko was there. The first four have no systemd in a container, so there was a stand-in for `systemctl`.

Version 1.31.0, the room under the music. In PhoneBox's own Android app 0.13.10 on a virtual phone, while a stand-in for a player played: Standby and Controls moved down under it, and nothing was covered. Not on a real phone.

Version 1.30.0, in PhoneBox's own Android app 0.13.10, on a virtual phone with Android 14 on the Linux laptop, as if it hung on a cable. The phone said *PC not connected*. `dekko settings` named it and asked whether it is yours; 3.8 seconds after the click it was connected and showed Dekko's pages. *Allow or deny Claude Code on the phone* was switched on, and the hook run as it then stood in the settings of Claude Code, with a request as Claude Code sends it. The command came up over Shortcuts, *Allow* asked for a second tap, *Deny* did not, and both answers were back at the hook. After `uninstall` the settings of Claude Code, with a hook of their own in them, were what they had been before. In a paired browser the same with Codex's hook; a browser alone gets no question, which is how PhoneBox means it. On Windows 11 in a virtual machine, with PhoneBox 0.13.9 and no phone: both switches on and off, the hooks run from the Command Prompt and from PowerShell, and the agents' own settings kept. In the same app every page was then reached with a finger: Tasks, Stopwatch, Shortcuts, Music and Agents sideways and in this order, Controls with a swipe down and Standby with one up, and back, without an error in the app's log. Dekko's own program did not run beside it, so no time ran and no task was ticked off there. Not tried: a running session of Claude Code or Codex, `/hooks` in Codex, and all of this on a Mac.

Version 1.30.0, a photo behind the pages on Windows. On Windows 11 in a virtual machine with PhoneBox 0.13.10 and its panel in a browser, as large as an iPad Pro 11 and as a phone: the photo showed behind Shortcuts and, on the tablet, behind the clock beside them, with the icons of the real apps. The settings page had said since 1.24.0 that PhoneBox has none, whatever PhoneBox had: the stand-in for PhoneBox in the tests gave its answer in another form than the real one. Since then the stand-in's answers to thirteen questions were laid beside the real ones.

Version 1.29.0 with PhoneBox 0.13.10, on the day that came out. On the Linux laptop with the real one and its panel in a browser: the three steps, pairing a browser, the stopwatch with a name typed on the computer, and swiping between the pages and to Controls and Standby. PhoneBox can lay its pages one below the other since then: on Dekko's pages a swipe sideways still turns them, and up and down still bring Standby and Controls. Not tried: its Android app.

Version 1.29.0, the three steps. On the Linux laptop with the real PhoneBox 0.13.9, in a home folder of its own and with a stand-in for systemd: the settings page was open while PhoneBox did not run. 3.9 seconds after its start the first step was ticked off, a second after *Apply* the second one, and a browser that was paired with the code as the third. From the start of PhoneBox to the last tick it took 12 seconds, with nobody reading. The same on Windows 11 in a virtual machine, from a computer with neither of them: ten seconds after the line from the README was pasted into PowerShell, the page was open in Edge, with that computer's own apps. PhoneBox 0.13.9 from its setup file, started from the Start menu, ticked off the first step, and a click on *Apply* the second. Not tried: the way through PhoneBox's Android app, and what Windows says when its setup file is opened with the mouse. The hotkey: with a computer slowed down so far that the test failed about every second time, not once in fifty after the change. The rim: with the real PhoneBox 0.13.9 and *Liquid Glass*.

Version 1.28.0, a new name typed on the computer. On a Mac with macOS 27, with its own Python and a stand-in for PhoneBox: the window came up in front, what was typed came back with its accents, the time ran for it and the name was in the user's `config.json`. Taken back on the phone, the window was gone after 2.4 seconds, and the program from before was in front again. On the Linux laptop with the real PhoneBox 0.13.9 and its panel in a browser, and a stand-in for the window: a name to start with, one for what runs already, *Cancel* on the phone, a name removed with a hold, and the names switched off. One fault was found there: a program that is installed and cannot open a window looked like somebody who pressed Escape. Now the next one is asked, and if none can, the phone says so. Omarchy's own window was opened, typed into and closed in its real desktop. `zenity` and `kdialog` were typed into with invented keys, on a bare screen without GNOME or KDE around it. On Windows 11 in a virtual machine, with the real PhoneBox 0.13.9: the window was in front about a second after the tap, over a browser, with the cursor in its line; typing and Enter, Escape, and *Cancel* on the phone. Not tried: a real phone, and the window in a real GNOME or KDE.

A swipe that stopped half way was found by a test that failed once, on GitHub: the list of names under the finger was drawn anew in that moment. On a slowed-down computer it came back four times within a minute and a half, and after the change not once in more than fifty swipes.

Version 1.27.0, the timer as tiles. On the Linux laptop with the real PhoneBox 0.13.8 and its panel in a browser, with a made-up file of twelve weeks: one tap on 25 started it, a name said while it ran and one said after *Finish* were in the right line of the CSV file, and its minutes stood on it from then on. The ruler was dragged from 25 to 33 without turning a page of PhoneBox's, and 33 stayed as the sixth tile. The goal and the sound, changed on the phone, were in the user's `config.json`. Week, twelve weeks and year, there and back. On Windows 11 in a virtual machine, with the real PhoneBox 0.13.9: a timer of one minute was over 59.4 seconds after the tap, the goal set on the phone was in the config, and a task from a notes file, held for one minute and ticked off at zero, had its `[x]` and the day in the file ten seconds later. The sound gave no error there, and nobody could hear it. Not tried: a real phone, and this version on a Mac.

Version 1.27.0, the microphone on the whole screen. On the Linux laptop with the real PhoneBox 0.13.8 and its panel in a browser, and a stand-in for the sound server with one microphone: the light was on 1.2 seconds after a call began, a hold filled the screen, and a tap muted the microphone in 0.3 seconds. Muted on the computer itself, the screen was black after 0.4 to 1.2 seconds. Untouched for 100 seconds it stayed, and when the call ended it went after 0.8 seconds and the microphone was given back. One fault was found there: when the computer took a tap back within a tenth of a second, the phone went on saying *Muted*. Now a tap without an answer is taken back after three seconds. Not tried: a real call, a real phone, and this version on a Mac or on Windows.

Version 1.26.0, the timer and the weeks. On the Linux laptop with the real PhoneBox 0.13.8 and its panel in a browser, with a made-up file of twelve weeks: a tap on the bars, on a day and beside it, and swipes there, which turned no page of PhoneBox's. A timer of one minute was started with a tap on a name, and the phone sent to Agents. After 59.5 seconds the island was green, and a third of a second later the computer played its sound, once. A tap led to the four answers, *Go on* counted up from 1:00, and *Finish* wrote one line of one minute. *+5 min*, tapped four times within a second, made twenty minutes. Pausing, and less than a minute, as with the stopwatch. The sound was only counted, by a program in place of `pw-play`. Not tried: a real phone, and the sound on Windows.

Version 1.25.0, the music island. On the Linux laptop with the real PhoneBox 0.13.7, its rules and its panel in a browser, and a stand-in for the music player: a key on the computer started music, and the phone went to Music as before. On Shortcuts a tap on the island paused it, and on the next page it was still there, paused. Another tap played on, and the page stayed for the 35 seconds we looked; without the change in the helper PhoneBox would have turned to Music. A new song said its name for four seconds. A hold opened Music. What the helpers say when is tested with the same nine cases for the Mac and for Windows and Linux. Not tried: a real phone, and the real PhoneBox on a Mac or on Windows.

Version 1.24.1, covers on Linux. Its own function on the Linux laptop with the ImageMagick 7 that Omarchy brings: a wide picture became a square of 600 pixels, a small one stayed small. The tests run the same program where it is installed, and look through every file for names that are made nowhere.

Version 1.24.0, a photo behind the pages. On the Linux laptop with the real PhoneBox 0.13.7 and its panel in a browser, as a phone lying and as a tablet: a photo for all pages showed behind Shortcuts, Agents and the stopwatch, with Dekko's own colours and with Latte. So did one that only Shortcuts had, also after Dekko was installed again, and a slideshow. Music, with nothing playing, showed it too; with a song it was only looked at in the demo. A change in PhoneBox, of the photo, of how dark it is or of the blur, was on the panel after 0.3 to 1.3 seconds. That the words stay easy to read was measured in the browser, with a white, a black and a coloured picture under the 45 % of PhoneBox. With PhoneBox's theme *White* and a dark theme of Dekko's, next to nothing of the photo is left. The hotkeys on the same PhoneBox: *next* twice, 0.12 to 1 second apart, went two pages 15 times out of 15; before, it was one page at some of these distances. Not tried: a real phone, and the real PhoneBox on a Mac or on Windows.

Version 1.23.0, the app a message came from. On the Linux laptop with the real PhoneBox 0.13.5 and its panel in a browser, in a Hyprland 0.57 of its own: messages of two terminals, foot and Ghostty, came up, and *Open* had the right window in front after 0.14 seconds. Pressed again, it stayed there, and with foot closed it was started after 0.2 seconds. The same with PhoneBox 0.13.7, and there the stopwatch as well: its page after the first press of a hotkey, a tap on a name, *Finish*, *Undo* and the pause. In containers with the real shells of GNOME 48.7 and 46.0 and of KDE Plasma 6.3.6, with the helper alone and no phone: GNOME's Console said that a command had ended, Firefox ESR passed on what a website said, one message was sent by GLib and one by KDE's portal for apps in a sandbox. Each was heard, came once and under the right name, and opened the right app within 0.2 seconds. On GNOME 46 only the one of GLib was tried: the app was started, and the overview GNOME begins with lay over it. On Windows 11 in a virtual machine: real notifications in the names of Calculator, Edge, Character Map and Notepad each opened their app, a second time as well, and one of an app that was not picked did not come. Not tried: a real phone, a real Slack or Telegram, Sway, i3 and niri.

Version 1.22.0, the stopwatch. On the Linux laptop with the real PhoneBox 0.13.5 and its panel in a browser, in a Hyprland 0.57 of its own: a tap on a name started it after 0.2 seconds, and after 68 seconds the page said 1:08. The screen was locked the way Omarchy's own shell does it. Dekko noticed after 3 to 5 seconds, and once it was open again the time went on without the 20 seconds in between. *Finish* put a line into the file, *Undo* took it out, and the command for the keyboard paused it and let it go on. Untouched for two minutes, the panel stayed on the stopwatch; with nothing running, PhoneBox went back to its first page as always. With one minute in place of the three hours, a session nobody came back to ended at the last key that was pressed. On Windows 11 in a virtual machine with PhoneBox 0.13.6: the same taps, and the lock of Windows itself, noticed after 1 to 5 seconds and over 2 seconds after the password. A file held open by another program got its line within a minute of being free. LibreOffice 26.8 shows the file in four columns, with the minutes as numbers. Not tried: a real phone, a computer that really sleeps on Windows and Linux, Numbers, and Excel.

Version 1.21.0, notifications of apps. On the Linux laptop, on the desktop's own message bus: one from `notify-send` was heard. Then with an installed Dekko, the real PhoneBox 0.13.5 and its panel in a browser on the same laptop, on a bus of its own: two messages of an app that was picked came up, the code from a bank that was not picked did not, and one made of nonsense stopped nothing. Since PhoneBox only counts a paired phone, the watcher was told that one was there. 30 popups in a row were each sent and taken back at once: all 30 came up, and in more than 4,000 looks at PhoneBox's `data.json` none of their words was found in it. On Windows 11 in a virtual machine, with real notifications and the sending written down instead of sent: a new one was found once, what was there before and what came during a pause was left out, and nothing went out while Do Not Disturb was on. Asking Windows takes 22 ms every two seconds there. Not tried: a real phone, real messengers, a locked computer, a complete KDE or GNOME desktop, and the question Windows asks where nobody has decided yet.

Version 1.20.1, how long a tap takes. On the Linux laptop with the real PhoneBox 0.13.5 and its panel in a browser on the same laptop, from the finger leaving a tile until its command had run, 40 taps each: 209 ms before and 133 ms now in the middle, 222 and 149 at the longest. On Windows 11 in a virtual machine, from the start of the helper until the command had run, 15 times each: 463 and 303 ms. On a Mac with an M4, counted the same way, 40 times with a stand-in for PhoneBox: 40 ms, 64 at the longest. Not measured: over Wi-Fi, and with a real phone.

Version 1.20.0: Controls and Standby from every page, the pull that refreshes, the bar that waits, projects, and hotkeys that go back. In the demo with a finger made by the browser, lying, standing and as large as a tablet. Then with the real PhoneBox 0.13.5 and its panel in a browser, on the Linux laptop and on Windows 11 in a virtual machine: hotkeys there and back between Shortcuts, Music, Tasks and Agents, and Controls and Standby over them. On Linux also the pull, the bar, and a project chosen and put back, with a stand-in for Todoist. Not tried: a real finger on a real phone, how the buzz feels, Todoist's own server, and the real PhoneBox on a Mac.

Version 1.19.0, more pages of tiles. With the real PhoneBox 0.13 on the Linux laptop and its panel in a browser, in a home folder of its own: two further pages installed, swiped through from Shortcuts to Music, a tile on the second one tapped, and its command ran and showed its tick. Then one page fewer, none, and uninstalled: PhoneBox had its own pages back in the same order each time. Not on a real phone.

Version 1.19.0, Brazilian Portuguese. Every page looked at in the demo, lying and standing, for words that do not fit. Nobody who speaks it every day has read them yet.

Version 1.18.0, tiles that press keys. In a separate Sway desktop on the Linux laptop, with the real PhoneBox 0.13 and `wtype`, and a terminal that wrote down what it got: Ctrl+Shift+S, then Alt+A and F5 from one tile and in this order, then Ctrl+comma, each exactly as set. Not tried: the press itself on a Mac, on Windows, on X11, on KDE and on GNOME. PhoneBox does it, the same way as for its own keys.

Version 1.17.0, theme and wallpaper. In a separate Omarchy desktop on the Linux laptop, with Omarchy's own bar and its own command to change a theme, and a stand-in for PhoneBox that wrote down when each value came. Five changes in a row: the new colours were there 0.23 to 0.32 seconds before the desktop itself began to turn, the new wallpaper at most 0.3 seconds after that, while the desktop was still turning. A picture of 5120 by 2880 dots takes 0.8 seconds to make small, one of 1920 by 1080 a quarter of a second. How much of a picture the phone shows was measured on screenshots, with white, black and striped pictures behind a dark theme, a light one and Dekko's own. Not tried yet: an old phone in the hand with a wallpaper, and wallpapers of a desktop other than Omarchy.

Version 1.16.0, GNOME. In containers on the Linux laptop, with the real GNOME Shell and a screen that exists only in memory: 48.7 from Debian 13 and 46.0 from Ubuntu 24.04, with Calculator, Text Editor and Console. The whole of Dekko ran against a stand-in for PhoneBox. A tap brought the right window to the front, also out of the overview, a second one the window before, a hold closed it, and the dots followed within a second. A tap on an AI session brought the right one of two windows of one terminal to the front (48 only). Locked and unlocked, the dots stayed and followed again (48 only, the other container could not lock). Both versions said to the tenth of a second when nobody had touched anything. They did so without the extension too, and again after GNOME had ended and started anew. The extension was installed from GNOME's site with the line in [SETUP.md](SETUP.md#gnome), and Dekko found the windows without signing out. The watcher took 0.1 % of one processor core while nothing happened. Not tried: a complete GNOME desktop on somebody's desk, with a phone, more than one screen or workspace, and GNOME on X11.

Version 1.15.0, KDE. In containers on the Linux laptop, with KDE's real window manager and a screen that exists only in memory: KWin 6.3.6 from Debian 13 and KWin 5.27.5 from Debian 12, with KCalc, KWrite and Konsole. A tap brought the right window to the front and a second one the window before, a hold closed it, and the window manager told of every change. With 6.3.6 the whole of Dekko ran against a stand-in for PhoneBox: a tap opened an app that did not run, the dots followed within 0.7 seconds, and the watcher took 0.1 % of one processor core while nothing happened. After Dekko had left, its script spoke six more times and then no more. Both versions also said to the second when nobody had touched anything, which is what lets the phone rest. A tap on an AI session brought the right one of two terminals to the front, and fifteen apps got their own icon from KDE's theme. Not tried: a complete Plasma desktop on somebody's desk, with a phone, more than one screen, and KDE on X11.

Version 1.14.0, the branch of a session. On the Linux laptop, with one program running in a checkout and one in a worktree of it: the right repository and the right branch for both, although the worktree's folder has another name. The Mac's helper is asked the same by the test suite, with real worktrees. The pictures of apps were compared with KDE's icon theme from Debian 13: of 527 names, three had led to a picture that is not the app's own, Telegram's among them, and now none does. On the laptop no app lost its picture. Not tried by us: a whole KDE desktop, and agents in several worktrees with a phone beside them.

Version 1.13.1, a session in one of several VS Code windows. On a Mac with VS Code 1.151 and three windows, each with a session in its terminal, one of them in a folder two levels below the one the window shows, and the Finder in front: four taps, and the right window came to the front each time. With 1.13.0 it was one of four. No new window opened. Not tried: Cursor and other editors made from VS Code, windows with several folders outside our own tests, and VS Code on Windows and Linux.

Version 1.13.0, the window of an AI session. On a Mac with two copies of Ghostty open and the Finder in front: three taps on two sessions, and the right window came to the front each time. In a herdr of its own the right pane was chosen, both where herdr knows the program as an agent and where it does not. On the Linux laptop, with Hyprland, foot and tmux: four taps on three sessions, two of them in different windows of one tmux. Each time Dekko asked for the right window, and tmux turned to the right pane. The laptop was locked, so no window could come to the front there; Dekko asks for it as it does for an app. Not tried: iTerm, Terminal's tabs, and Windows with a real agent.

Version 1.11.2, load while nobody touches anything, in percent of one processor core. The pages were measured for 14 seconds each in Chromium on a Mac with an M4, so an old phone needs far more; what counts is before and after. The helper was measured for 45 seconds against a stand-in for PhoneBox:

| | 1.11.1 | 1.11.2 |
|---|---|---|
| Mac controls | 18.3 | 1.0 |
| Music, playing | 2.8 | 0.9 |
| Music with lyrics | 4.0 | 2.1 |
| Standby, no song | 0.6 | 0.2 |
| The helper on a Mac, with a phone and without | 0.2 and under 0.1 | the same |
| The helper on Linux with Hyprland | 0.1 and 0 | the same |
| The helper on Linux, on a desktop Dekko cannot talk to | 4.7 and 0.2 | 1.3 and 0.2 |
| The helper on Windows | 0.3 and 0 | the same |

Version 1.11.0, on Windows 11 (24H2) in a virtual machine without a graphics card:

| | |
|---|---|
| Recording | From the tap to the first picture it took about a second, and 0.4 seconds to save. Its colours were right to within 4 of 255 |
| A normal half minute | A song playing in Edge, the next one, Notepad opened, typed in and moved, in Full HD: no gap in the music, and small text stays sharp. A heavy page moves only as fast as that computer draws it, there about 5 pictures a second |
| Sound and picture | A window that turns white when Windows hears a beep, filmed for 45 seconds: the two were 0.04 to 0.11 seconds apart in the film, the window's own delay included, and no further apart at the end |
| Sizes | All had 30 pictures a second. 1280×800 and 1920×1080 took about one of six processor cores while little moved, 1920×1080 with everything moving two and a half, 3840×2160 four. A graphics card should take over much of that |
| Memory | About 195 MB in Full HD, the same after 24 seconds of movement as at the start |
| The microphone | The light on the phone's edge named *Dekko Recorder*. The microphone was one that hears nothing |
| Windows signing out | A window that Windows asks was asked. The file was whole after 0.3 seconds |

Version 1.10.0: the tests for Windows ran on Windows 11 in a virtual machine as well.

Version 1.8.0, on Windows 11 (24H2) in a virtual machine, with the official PhoneBox 0.13.0 and its own panel in a browser as the phone:

| | |
|---|---|
| Installing | 4.5 seconds from nothing, its Python included. After a restart it was there by itself |
| Shortcuts | Apps, websites, a folder and commands: opening, to the front, to the taskbar, closing, with their dots. From the tap to the window it took 0.1 to 0.3 seconds, for an app that had to start first 1.2 |
| Controls | Volume, sound output, Do Not Disturb, the Snipping Tool, locking |
| Music | A page in Edge: title, artist, cover, pause, seeking, next |
| Tasks from notes | Done with its next line, moved to tomorrow, opened in Notepad |
| Colours | Light and dark, within a few seconds |
| The watcher | Ended by force, it was back after 30 seconds |
| Leaving | Standby came after the set minute without a touch, the dark screen when it was set to come, and both went 1.7 seconds after the mouse moved |
| Meetings | A public calendar, read through PhoneBox |
| Taking it away | Nothing but the config is left. Installing again at once works, and so does it after a program of Dekko's was still open |
| Adding a device | PhoneBox answered in the network as soon as Windows' firewall was told to allow it |

Version 1.7.0, on a Mac with macOS 27 and a list of reminders made for it:

| | |
|---|---|
| Tasks from Reminders | The list was on the panel a third of a second after the start. A tick there completed the reminder within 0.03 seconds, and one that repeats every day came back on its next day |
| Moving one | It kept its time, and its alarm moved along |

Version 1.5.0, with the official PhoneBox 0.13.0 on the laptop with Omarchy, a made-up vault and Safari's engine as the phone:

| | |
|---|---|
| Tasks from notes | They were on the panel with their days, priorities and tags. A tick there ticked the line in the note. A task that repeats got its next line, and the line ends of a note from Windows stayed as they were |
| Four ticks in quick succession | All four were in the notes, two of them in the same one |

Version 1.4.0, with the same PhoneBox on the same laptop:

| | |
|---|---|
| `dekko pair` in a terminal | PhoneBox's network panel was off. A yes turned it on, the code was there after 2 seconds, and Apple's own QR reader read the picture |
| The button on the settings page | From "Nothing is connected now" to "Connected now: 1 browser", on a Mac against that PhoneBox |
| Safari's engine as an iPhone | Paired with the code. All pages upright, in Safari's size and in full screen, with live values, the red light and the layers |
| Older engines | Those of Safari 15.4 and 16.0 show all five pages, alone and in PhoneBox's panel, without a script error |

Version 1.3.0, the new parts only:

| | |
|---|---|
| Microphone light on a Mac | A real screen recording and a dictation program were seen and named. Muting and unmuting worked on a microphone nobody used. Not tried: a real call, muting during one, and a camera that is on |
| Microphone light on Omarchy | A recording program was named, and could be ignored |
| Resting when you leave, on Omarchy | The desktop reported the time without a touch as it should |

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

- **On Windows:** a real phone, a real microphone or camera, recording with a graphics card's own encoder, more than one monitor, joining a meeting, sleep, screens off, Windows 10, and a computer with an ARM processor.
- **Notifications of apps:** on a real phone, from a real Slack or Telegram, while the computer locks, and on a KDE or GNOME desktop somebody works on: only their shells were tried, in containers.
- **`brew upgrade`** from one release to the next: only against a stand-in.
- **On Linux:** a phone on the cable, locking, sleep, screens off, joining a meeting, and a complete KDE, GNOME, Cinnamon, MATE or Xfce desktop with somebody at it. The Tasks page runs the same program as on a Mac.
- **On a real phone:** the Tasks page, meetings, screen recording, lock, screens off and sleep, and Standby while the Mac is locked.
- **Reading calendars**, which needs a person to give permission.
- **A WebView as old as Chromium 80.** A test looks for features it lacks, but no such phone was used.
- **An iPhone or iPad on our own desk.** Readers [use an iPhone 15 and an iPad Pro](#tried-by-others). Their pages, and the two halves of a tablet, were tried on a computer in those sizes, also in PhoneBox's own panel. What only Apple's devices have was built from Apple's documents and WebKit's source: the notch, the page on the Home Screen, the certificate that is not kept there.
- Pairing from a Mac's own PhoneBox, where macOS may ask whether it may accept connections.
- Firefox as a panel, Intel Macs, and macOS versions other than 27.

If you try one of these, an issue that says how it went helps, also when it went well.
