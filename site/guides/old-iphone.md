title: How to use an old iPhone as a touch panel for your computer
heading: An old iPhone beside your keyboard
tab: Old iPhone as a touch panel for a Mac, Windows or Linux computer
description: Every iPhone from the 6s on can show your apps, music, tasks and a clock beside the keyboard, in Safari and without an app. What it needs, the three steps, how it stays on, and how to keep its battery at 80 percent.
short: From the iPhone 6s on, in Safari, with nothing to install on it.
answer: Every iPhone from the 6s on can do it, and it needs no app. Scan a picture, type a code, and it shows your apps, the song with its lyrics, your tasks and a clock, beside the keyboard of a Mac, Windows or Linux computer.
date: 2026-12-25
order: 2
shows: keys
next: old-ipad plugged-in what-to-do
---
## Which iPhones can do it

Dekko’s pages need iOS 15.4. Apple’s [list for iOS 15](https://support.apple.com/guide/iphone/supported-models-iphe3fa5df43/15.0/ios/15.0) begins with the iPhone 6s and the first iPhone SE. An iPhone 6 stops at iOS 12, and that is too old.

| iPhone | Last version | Newest fixes from Apple |
|---|---|---|
| 6s, 7, first SE | iOS 15 | May 2026 |
| 8 and X | iOS 16 | May 2026 |
| XR, XS | iOS 18 | December 2026 |
| 11 and later | Still gets new ones | December 2026 |

The dates come from [Apple’s own list](https://support.apple.com/en-us/100100). To see how large the keys would be on yours, [look it up](/phones/).

## Three steps

1. **On the computer,** [install PhoneBox and Dekko](/#install). PhoneBox is the open source program that connects the two.
2. **On Dekko’s settings page,** press *Add an iPhone or iPad*. The first time it asks whether PhoneBox may answer in your network.
3. **With the iPhone,** point the camera at the picture and type the code. It works once, for five minutes.

In between, Safari warns you that the connection is not private. It is encrypted, but with a certificate that PhoneBox made on your own computer, and Safari does not know that one. *Show Details*, then *visit this website*. Dekko tells you how the fingerprint of the certificate has to start.

Then *Share*, *Add to Home Screen*. Opened from there, the panel fills the whole display, with no address bar. Some versions of iOS do not keep a page like that when the certificate is a home-made one. If it stays empty, [Tailscale gives your computer a proper one](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/SETUP.md#an-iphone-an-ipad-or-anything-with-a-browser).

## How it stays on

- **Auto-Lock.** Settings, Display & Brightness, Auto-Lock, Never. In Low Power Mode it goes dark all the same
- **Guided Access** keeps it on this one page when somebody else picks it up. Settings, Accessibility. [How it works](https://support.apple.com/en-us/111795)
- **Lying or standing.** Turn it, and every page lays itself out anew

## Battery

A battery that is always full [ages faster](/guides/plugged-in/). Only the [iPhone 15 and later](https://support.apple.com/en-us/108055) can stop at 80 percent by themselves. An older one can do it with a smart plug, because Apple’s Shortcuts app has an automation for it:

1. Shortcuts, Automation, new personal automation, [Battery Level](https://support.apple.com/guide/shortcuts/setting-triggers-apde31e9638b/5.0/ios/15.0)
2. *Rises above 80 percent*: switch the plug off
3. A second one, *falls below 30 percent*: switch it on
4. For both, [turn off *Ask Before Running*](https://support.apple.com/guide/shortcuts/enable-or-disable-a-personal-automation-apd602971e63/5.0/ios/15.0)

It works with a plug you can switch in Apple’s Home app. Without one, a timer that gives it an hour or two a day does well.

## What Apple has of its own

- **StandBy** makes a clock of an iPhone that lies on its side [on a charger](https://support.apple.com/guide/iphone/use-standby-iph878d77632/ios). It came with iOS 17, so an iPhone X or older has none, and it knows nothing about your computer
- **iTunes Remote** [controls Apple Music on a Mac](https://support.apple.com/guide/music/mus4cd95db32/mac), and only that

[Elgato’s app](https://apps.apple.com/us/app/elgato-stream-deck-mobile/id1440014184) makes six Stream Deck keys of an iPhone for free. It wants iOS 17.

## What is different from an Android phone

- It connects over Wi-Fi only, not over the cable
- It does not buzz when you hold an icon. Safari does not let a page do that
- PhoneBox cannot see how full its battery is

Everything else is the same: the lyrics, the red light for the microphone, the clock when you leave.

## Tell us about yours

The pages were built and tested with Safari’s own engine, down to the one in iOS 15.4, and paired with a real PhoneBox. A real iPhone has not stood on our desk yet, but [a reader paired an iPhone 15](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upyxd8lrvgl/) with iOS 27: the pages, swiping between them and the Agents page worked. If you try yours, [say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=it-works.yml), good or bad.
