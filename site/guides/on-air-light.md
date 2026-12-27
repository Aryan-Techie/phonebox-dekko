title: An on air light that turns itself on when your microphone does
tab: On air light that follows your microphone: four ways to have one
description: A light that goes on by itself when a call starts. A USB light, a script with OverSight, a lamp with Home Assistant, or an old phone beside your keyboard. What each one watches, what it costs, and who sees it.
short: Four ways to have a light for calls that nobody has to switch, and what each one really watches.
answer: Decide first who should see it. For the people around you, take a USB light or a lamp. For yourself, take an old phone on the desk, which also mutes you. And check what the light follows, because some follow your status in Teams and not the microphone itself.
date: 2026-12-26
order: 10
shows: live
next: microphone stream-deck power
---
## What should it follow?

There are two kinds, and shops seldom say which one they sell.

- **Your status.** The light asks Teams, Zoom or Slack whether you are in a call. A call in another app, or a voice message you record, does not turn it on
- **The microphone.** The light asks the computer whether anything listens. That covers every app, also the one you forgot to close

The second kind is the honest one. It is also the one that goes on when your dictation does.

## The four ways

| | Follows | Costs | Who sees it |
|---|---|---|---|
| [Luxafor Flag](https://luxafor.com/ptroduct/flag), by USB | Your status in Teams, Zoom, Slack or Google Calendar | About 28 euros | Everybody around you |
| [OverSight](https://objective-see.org/products/oversight.html) and a script, on a Mac | Microphone and camera | Nothing, if you have a lamp it can switch | Whoever sees the lamp |
| [Home Assistant](https://companion.home-assistant.io/docs/core/sensors) with its Mac app | Microphone and camera | Nothing, if you run it already | Whoever sees the lamp |
| An old phone with [Dekko](/features/#live) | Microphone and camera | Nothing, if you have the phone | You |

Prices from December 2026.

## With a script on a Mac

OverSight is free and open source, and needs macOS 12 or later. It tells you when the microphone or the camera goes on. Under *Action* you can also give it a script that runs each time, and its makers name an "on air" light as an example.

If your lamp works with Apple's Home, make two shortcuts in the Shortcuts app, one that turns it on and one that turns it off. The script then only has to run the right one:

```
shortcuts run "On air"
```

Turn on *Pass Arguments* too, so that the script learns what happened. [This one](https://gist.github.com/SeanMcTex/bcb78d005da92fa5fbcab1e4a9e1fd57) does it for the camera and is a good start.

## With Home Assistant

Its app for the Mac reports two things you can build on: `binary_sensor.audio_input_in_use` for the microphone and `binary_sensor.camera_in_use` for the camera. Make an automation that turns a lamp red while one of them is on. This is the way to go for a lamp outside the door.

## With an old phone

This light is for you and not for the door. While an app uses the microphone or the camera, the upper edge of the phone turns red and names the app, on every page. One tap mutes the microphone for all apps at once. When the call ends, so does the mute.

It works on a Mac, on Windows and on Linux. It only asks the system who listens. It does not open the microphone itself, and nothing is recorded.

For the rest of the day the phone has [your keys](/guides/stream-deck/), [the song that plays](/guides/now-playing/) and a clock. A lamp only has its lamp.

[Look up your phone](/phones/), or [try it here first](/). [How to install it](/#install)

## If the light is on and you are in no call

Then something listens. [How to find out which app it is](/guides/microphone/), on a Mac, on Windows and on Linux.
