title: StandBy on Android: a clock for an old phone
heading: StandBy, but on Android
tab: Does Android have StandBy mode? How to get the clock on an old phone
description: iPhones turn into a clock when they charge on their side. What Android has instead, on Pixel, Samsung and older phones, which apps do it, and how a phone beside your computer can follow it.
short: What Android has instead of the iPhone’s clock, from a setting that is there since 2012 to one that follows your computer.
answer: Not under that name. Android has had screen savers for charging phones since 2012, Pixels have a good one, and apps bring the look of the iPhone’s. If the phone stands beside a computer, it can also turn into a clock when you lock that.
date: 2026-12-25
order: 8
shows: standby
next: next-meeting burn-in plugged-in
---
## What the iPhone does

Put an iPhone on a charger, on its side, and leave it alone: it becomes [a clock with widgets](https://support.apple.com/guide/iphone/use-standby-iph878d77632/ios). It is one of the few new things a phone learned in years that has nothing to do with looking at it more.

## What Android has already

Look in Settings for Display, then **Screen saver**. It starts when the phone charges or stands in a dock, and [it has been there since Android 4.2](https://developer.android.com/reference/android/service/dreams/DreamService).

- **Pixel:** clock, photos, colours, weather and [controls for the home](https://support.google.com/pixelphone/answer/2818748?hl=en). The Pixel 10 brought [a fuller one](https://www.androidauthority.com/how-to-use-google-pixel-10-screen-saver-feature-3591023/), and since September 2026 you can [swipe between several](https://www.droid-life.com/2026/09/16/android-17-qpr1-brings-screen-saver-enhancements/)
- **Samsung:** [photos while it charges](https://www.samsung.com/ae/support/mobile-devices/how-to-enable-screensaver-on-my-samsung-phone/), and the always-on clock
- **Any phone:** Google’s Clock app has [a dim night clock of its own](https://support.google.com/android/answer/6143369?hl=en) in its menu

For an old phone on a bedside table this may be all you need. It is free and it is there.

## Apps that look like the iPhone’s

[StandBy Mode](https://play.google.com/store/apps/details?id=br.com.zetabit.ios_standby) has clocks and widgets, free with ads. [Night Clock](https://play.google.com/store/apps/details?id=com.firebirdberlin.nightdream) is plainer, has no ads and is [open source](https://github.com/firebirdberlin/nightdream). Both need Android 7.

## A clock that knows when you left

A clock beside a computer has one problem. While you work you want something else there: your apps, the song, the next meeting. The clock should come when you go.

That is how [Dekko](/features/#standby) does it. Lock the computer, and the phone shows the time, the weather, your next meetings with a button to join, and how far the day has come. Leave without locking, and it comes after ten minutes. After thirty the page is nearly dark. Come back, and your keys are there again.

It needs a Mac, a Windows or a Linux computer, [PhoneBox](https://github.com/ersinkoc/phonebox) to connect the two, and a phone with Android 5 or later.

Only want the clock? [It is also one file](/clock/), which PhoneBox imports. Nothing else to install, and a rule of PhoneBox’s brings it when you are away.

## Whatever you use, think of the screen

A clock is the worst picture for an OLED, because it is bright and never moves. Use a dim one, let it shift, and [read this](/guides/burn-in/).
