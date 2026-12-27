title: Which app is using my microphone?
description: How to see which app listens on a Mac, on Windows and on Linux, what the orange and green dots mean, how to mute every app at once, and how to have a red light for it on your desk.
short: Where a Mac, Windows and Linux tell you, and how to have a light for it on your desk.
answer: On a Mac, open Control Center: the app is named at the top, beside an orange dot for the microphone or a green one for the camera. On Windows, rest the pointer on the small microphone beside the clock. On Linux, look at the recording tab of your sound settings. Or have the name on your desk, in red.
date: 2026-12-25
order: 10
shows: live
next: on-air-light without-updates stream-deck
---
## On a Mac

A small dot in the menu bar tells you that something is on: **orange** for the microphone, **green** for the camera, **purple** when the screen is being recorded. Click Control Center and the app is named at the top.

To take the permission away, open System Settings, then Privacy & Security, then Microphone. Every app that ever asked is there with a switch.

The dot is easy to miss. It is a few pixels wide, it can hide behind the notch, and in full screen it is alone in a corner you do not look at.

## On Windows

A small **microphone** appears beside the clock while an app listens. Rest the pointer on it and it says which one.

Who listened before is in *Settings*, *Privacy & security*, *Microphone*: under *Recent activity*, and beside each app with the time. The switches there take the permission away. The camera has the same page.

## On Linux

GNOME and KDE show a microphone in the panel while something records. For the name, open the sound settings and look for the applications that record. With `pavucontrol` it is the tab called Recording. In a terminal:

```
pactl list source-outputs | grep application.name
```

For the camera there is no such list. This shows which programs hold it open:

```
fuser -v /dev/video*
```

## Muting it for everybody

The mute button of a call mutes you in that call. If two apps listen, the other one still hears you. To be sure, mute the microphone itself: on a Mac pull its input level down in System Settings, Sound. On Windows do the same in Settings, System, Sound, or press **Win + Alt + K** in the apps that know it. On Linux:

```
pactl set-source-mute @DEFAULT_SOURCE@ toggle
```

## A light you cannot miss

Radio studios have a red light for this. A phone beside your keyboard can be one.

[Dekko](/features/#live) paints the upper edge of the phone red while an app uses the microphone or the camera, and writes its name there. One tap mutes the microphone for all apps at once. When the last app stops listening the mute ends, so that you do not start the next call in silence.

It asks the system the same question as the dot in the menu bar. It does not open the microphone or the camera itself, and nothing is recorded.

You need [an old Android phone](/phones/), and a Mac with macOS 14, a PC with Windows 11 or 10, or a Linux computer. [How to install it](/#install)
