title: Dekko 1.4: your old iPhone can be the panel
heading: The iPhone in your drawer can do it now
tab: Dekko 1.4: old iPhones and iPads as a touch panel, and phones that stand up
description: Dekko 1.4 runs on every iPhone from the 6s and every iPad from the Air 2, with nothing to install on them. And every page has a second layout for a screen that stands upright.
short: iPhones from the 6s, iPads from the Air 2, with nothing to install on them. And phones that stand up.
answer: Until now you needed an old Android phone for this. From today an iPhone 6s from 2015 will do, or an iPad Air 2, or the browser of whatever else lies in your drawer. There is nothing to install on it. And it may stand up.
date: 2026-12-25
shape: turns
next: dekko-1-3 made-of-phones ninety-one-phones
---
![An iPad, an iPhone 8 and an iPhone X show Dekko's pages, drawn to the same scale](devices.webp "An iPad, an iPhone 8 and an iPhone X, drawn to the same scale. The pages are the real ones, with invented songs and tasks")

## Scan, type, done

There is no app for the iPhone, and it needs none. Safari is already there, and it is all this takes.

Dekko’s settings page has a new button, *Add an iPhone or iPad*. It shows a picture to scan and a code to type. A few seconds later the panel is on the phone. *Add to Home Screen*, and it fills the display like an app does.

The work underneath is done by [PhoneBox](https://github.com/ersinkoc/phonebox), which has a panel for browsers that hardly anybody knows. It is off until you want it, encrypted, and lets in only what you paired with a code that works once. Dekko asks before it turns it on, and uninstalling closes it again.

[Which iPhones can do it, and how they stay on](/guides/old-iphone/) and [what an old iPad can do](/guides/old-ipad/) each have a page now, and so do [31 iPhones and iPads](/phones/), with the size of the keys on every one.

## It stands up

![A phone turns from lying to standing, and its pages lay themselves out anew](loop-turn.webp "Turn it, and the page lays itself out anew")

Not every desk has room for a phone on its side, and an iPad leans against a wall best when it stands.

Now each page has a second layout. The icons stand in three columns with a dock below, and the cover sits above the song. It is the same page that rearranges itself, so nothing is missing in either. A browser follows your hand. In PhoneBox’s Android app you choose *Portrait* once, in its settings, or let it follow the phone.

[Scroll through the front page](/#upright) and watch forty-nine phones do it.

## What an old Safari can and cannot do

The oldest browser we wanted is the one in iOS 15.4, on an iPhone 6s that Apple stopped selling in 2018. So we ran the pages in that very engine, and in the one of iOS 16, and changed what did not work there.

- **The notch.** The pages keep clear of it, and of the line at the bottom. Their colours do not: those go to the very edge
- **The backdrop of the music.** Safari cannot blur a picture while drawing, so the cover is now made very small and drawn large again. That is a blur, and it costs next to nothing
- **The buzz.** Hold an icon on an Android phone and it buzzes. Safari does not let a page do that, so an iPhone stays quiet

## What we have not seen yet

A real iPhone on a real desk. The pages ran in Safari’s engine, in the size of an iPhone and with a notch, and they were paired with a real PhoneBox. What only the device itself has is built from Apple’s documents. If something is off on yours, [we would like to know](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=it-works.yml). If nothing is, we would like to know that even more.

## Getting it

New here? [Three steps](/#install). Already have it:

```
dekko update
```

It is free and open source, as before. Everything that changed is [in the changelog](/news/).
