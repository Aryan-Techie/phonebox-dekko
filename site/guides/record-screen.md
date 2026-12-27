title: How to record your screen with the computer's sound
heading: Film the screen, with its sound
tab: Record your screen with computer sound: Windows, Mac, Linux
description: Record the screen with the computer's sound and your voice, with what Windows 11, macOS and Linux already have, which switch people miss, and how to do it with one tap on an old phone.
short: What Windows, a Mac and Linux already have, the switch most people miss, and one tap for all of it.
answer: On Windows 11, press Win + Shift + R, choose an area, and unmute the speaker and the microphone in the bar before you start. On a Mac, press Shift + Command + 5 and choose Include System Audio under Options, which is there from macOS 27 on. On Linux it depends on the desktop. All three are free and already there.
date: 2026-12-25
order: 4
shows: controls
next: microphone windows stream-deck
---
## On Windows

Windows 11 has it built in, in the Snipping Tool:

1. Press **Win + Shift + R** and drag over the part of the screen you want
2. Look at the bar that appears. It has a **microphone** for your voice and a **speaker** for the computer's sound. This is the switch most people miss: a film without sound had both of them muted
3. Press *Start*, and *Stop* when you are done

In the settings of the Snipping Tool both can be on from the beginning: *Include microphone input by default* and *Include system audio by default*.

On Windows 10 the Snipping Tool takes pictures only. The Xbox Game Bar (**Win + Alt + R**) records an app or a game there, but not the desktop.

## On a Mac

Press **Shift + Command + 5**, then choose the whole screen or a part of it. Under *Options* you find:

- **a microphone,** for your voice
- **Include System Audio,** for what the Mac plays. Apple added it in macOS 27. Before that the film has no sound of the Mac's own, and people use another program

**Command + Control + Esc** ends the recording, or the button in the menu bar.

## On Linux

For a long time the recorders of GNOME and KDE made films without sound. KDE's Spectacle learned it with Plasma 6.8. Record ten seconds with yours before you count on it.

What works on nearly every desktop is [gpu-screen-recorder](https://git.dec05eba.com/gpu-screen-recorder/about/). It uses the graphics card, so the computer stays fast:

```
gpu-screen-recorder -w screen -f 60 -a "default_output|default_input" -o film.mp4
```

`default_output` is what you hear, `default_input` is your microphone. Leave one out if you do not want it. **Ctrl + C** ends the film.

## If you need more

Several scenes, your face in a corner, a live stream: that is [OBS Studio](https://obsproject.com). It is free and runs on all three. For "let me show you this quickly" it is a lot of program.

## One tap, on the phone beside your keyboard

A recorder has a small problem: its own window, bar or shortcut is on the screen you film.

[Dekko](/features/#controls) turns an old phone into a panel for your computer, and one of its buttons is *Record*. A tap films the screen you work on, with its sound and your voice. The phone counts the time. The next tap saves the film. Nothing of that is on your screen, so nothing of it is in the film.

It works on a Mac from macOS 15 on, on Windows 11 and 10 [since version 1.11](/blog/dekko-1-11/), and on Linux with the program above. The button is off until you switch it on, and what it films stays on your computer.

You need [an old phone](/phones/) and a minute. [How to install it](/#install)
