title: A now playing display from an old phone
description: Show the song, its cover and its lyrics on a phone beside your keyboard, from Spotify, Apple Music or YouTube Music on your computer. Four ways, from free to 220 dollars, and what happened to Spotify’s Car Thing.
short: The cover, the lyrics and three buttons beside your keyboard, whatever plays the music.
answer: The simplest way is the Spotify app on the old phone, which controls the one on your computer. If you use more than one player, or want lyrics in time and a page that turns up by itself, use a panel that reads what your computer plays.
date: 2026-12-25
order: 7
shows: lyrics
next: stream-deck standby plugged-in
---
## Why people want one

Spotify made one once. Car Thing was a small screen with a knob, and thousands of people put it on a desk, not in a car. On 9 December 2024 Spotify [switched all of them off](https://9to5google.com/2024/12/09/spotify-officially-kills-car-thing-remaining-units-no-longer-work/). Volunteers wrote [new software for it](https://github.com/usenocturne/nocturne), which says how much people liked it. [What to do with yours, or without one](/guides/car-thing/).

A ready-made display with a cover in coloured lights, [Tuneshine](https://www.tuneshine.rocks/), costs 219.99 dollars. The phone in your drawer has a sharper screen.

## Four ways

**The Spotify app.** Install it on the old phone, sign in, and use [Spotify Connect](https://support.spotify.com/us/article/spotify-connect/): one device controls what plays on the other. It shows lyrics for many songs. It knows nothing about any other player, and the phone needs your account.

**Apple’s remote.** If the music is on a Mac and the spare device is an iPhone or iPad, Apple’s [iTunes Remote](https://support.apple.com/guide/music/mus4cd95db32/mac) does it. There is none for Android.

**KDE Connect.** [Free and open source](https://kdeconnect.kde.org/), strongest on Linux. It shows what any player reports, with buttons. It is a remote control, so it looks like one.

**A panel that reads the computer.** PhoneBox and [Dekko](/features/#music) ask the computer what plays, so it does not matter whether that is Spotify, Apple Music or a tab with YouTube Music. Your music account stays off the phone.

## What Dekko shows

The cover, large, on a background in its colours. Lyrics in time with the song: tap a line to play from there. A bar you can drag. The volume, and which speaker it comes from. When music starts the page turns up by itself, and it does not do that for every video in a tab.

The lyrics come from [LRCLIB](https://lrclib.net), a free library that people fill in by hand. For that the phone sends the title, the artist and the length of the song, and [nothing else](/privacy/). If you leave the lyrics closed, it sends nothing.

On a Mac it needs one small program: `brew install nowplaying-cli`. On Linux it is `playerctl`, which most desktops have.

## Before you leave it on all day

A cover that stands still for hours is a picture that stands still for hours. Songs change, so this is less of a problem than a clock, but read [how to keep a screen from burning in](/guides/burn-in/).
