title: Dekko 1.11: Windows records its screen
heading: Record, now on Windows too
tab: Dekko 1.11: record a Windows screen with one tap on a phone
description: Dekko 1.11 brings the Record button to Windows. One tap films the screen with the computer's sound and your voice, the next one saves it. Nothing to install, and why sound and picture stay together.
short: One tap films the screen with its sound and your voice. The last thing Windows was missing.
answer: Since version 1.11 the Record button works on Windows. One tap on the phone films the screen you work on, with the computer’s sound and your voice, and the next one saves it as an .mp4 in Videos. It needs Windows 11, or 10 from version 1903 on, and no other program.
date: 2026-12-25
order: 10
shows: controls
next: dekko-1-10 dekko-1-8
---
When Dekko came to Windows, one line in the list said what was missing: recording the screen. That line is gone.

## How it goes

Switch on *Record button* under *Controls* on the settings page and press *Apply*. From then on:

- **A tap** on *Record* films the screen with the window you are in. The phone counts the time
- **The next tap** saves it, as an `.mp4` in *Videos*

Your voice comes along if you want it to. If there is no microphone, or Windows does not allow it, the phone says *no mic* right away, and not after an hour of talking.

## How you know it runs

Three ways, and none can be missed. Windows itself draws a yellow frame around the screen. The button on the phone blinks. And if the microphone is used, the upper edge of the phone is red, with the name *Dekko Recorder* in it. The frame is not in the film.

## The hard part was a quarter of a second

The first version made a fine film in which every sound came too early. You would not have noticed it with music. You would have noticed it with somebody talking.

So we put a window on the screen that turns white the moment Windows hears a beep, filmed it, and measured the film. Three things were wrong, one after the other: Windows' encoder shows a picture too late when nothing has moved before it, the sharper setting of the same encoder begins its film a tenth of a second late, and a picture is already a little old when Windows hands it over. Now you see the flash when you hear the beep, at the end of a film as at its beginning.

## If something comes in between

If you sign out or shut down during a recording, it is saved first. The same goes for taking Dekko away, and that one is new on the Mac and on Linux as well: before, the recording went on and had no button any more.

## What nobody has seen yet

It was built and measured on Windows 11 in a virtual machine, which has no graphics card and no real microphone. Yours has both. If the film from yours is good, or if it is not, [please say so](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=it-works.yml).

You only want to record something once, without a phone? [Here is what your computer already has for that](/guides/record-screen/).
