title: How to set up PhoneBox, and where to download it
heading: PhoneBox, set up safely
tab: PhoneBox: where to download it safely and how to set it up
description: PhoneBox turns an old Android phone into a panel for a Windows PC, a Mac or Linux. The only real download, what to do about the warnings, connecting by cable or Wi-Fi, and what works on an iPhone. Checked in December 2026.
short: The only real download, the warnings you will see, and cable or Wi-Fi, step by step.
answer: Download PhoneBox only from its page on GitHub. It has no other website, and a copy with another address has spread malware. Install it on the computer, connect an Android phone by cable or Wi-Fi, and pick a page. It is free, open source and needs no account.
date: 2026-12-26
order: 2
shows: keys
next: phonebox-mac what-to-do stream-deck
---
## What it is

[PhoneBox](https://github.com/ersinkoc/phonebox) is a small program on your computer and an app on an old phone. Together they put pages of your computer on the phone: its load, the song that plays, the weather, buttons that open things, how much of your AI plan is left. Ersin Koç began it in November 2026, and it is open source under the MIT licence.

We did not make it. We make [Dekko](/), an add-on that puts five finished pages on top. The phone in the picture shows ours. Everything below is about PhoneBox alone, and you need no Dekko for it.

## Where to download it

Only here: [github.com/ersinkoc/phonebox/releases](https://github.com/ersinkoc/phonebox/releases/latest).

PhoneBox [has no other website, no mirror and no page in an app store](https://github.com/ersinkoc/phonebox/blob/main/SECURITY.md#official-downloads). Its makers warn of a copy under `phoneboxpc.com`. According to a report they received, that one asks for administrator rights and installs a program that mines cryptocurrency.

Two signs that something is wrong:

- **It wants an administrator.** The real one never asks for that on Windows
- **The address of the download** does not begin with `github.com/ersinkoc/phonebox`

If you ran such a copy, treat the computer as infected. [What to remove](https://github.com/ersinkoc/phonebox/blob/main/SECURITY.md#official-downloads) is on PhoneBox's security page.

## On the computer

| | Take | What you will see |
|---|---|---|
| Windows 10 and 11 | The file that ends in `setup.exe` | "Windows protected your PC". Choose *More info*, *Run anyway* |
| Mac | The `.dmg` with `arm64`, on an Intel Mac the one with `x64` | macOS blocks it the first time. *System Settings*, *Privacy & Security*, *Open Anyway*. [More about Macs](/guides/phonebox-mac/) |
| Linux | The `.deb` or `.rpm` for your system | It installs like any package you download |

The warnings come because the program is not signed yet, not because something was found in it. They are the reason why the address you got it from matters so much.

If *Smart App Control* is on in Windows 11, it blocks PhoneBox and offers no way around. PhoneBox itself advises to leave that protection on and to wait for the signed version.

The settings are then at `http://127.0.0.1:8765` in your browser. That address works only on this computer.

## Connect the phone

It has to be Android 5 or later. Choose one of two ways.

**By Wi-Fi,** without any developer options:

1. In PhoneBox's settings, under *General*, *Wi-Fi & Tailscale*, turn on *Let the phone connect without the USB cable*, then save and restart it there
2. Click *Pair a phone over Wi-Fi*. The first QR code brings the app to the phone, the second one connects it
3. Compare the code on both screens before you agree

**By cable,** which also wakes the phone when you plug it in:

1. On the phone, under *Settings*, *About phone*, tap *Build number* seven times. Then turn on *USB debugging* in the *Developer options*
2. Plug it in with a cable that carries data. Many charging cables do not
3. Tap *Allow* on the phone and click *Trust* on the computer. PhoneBox then puts its app on the phone

On Windows the cable needs one more program: `winget install Google.PlatformTools`.

## With an iPhone or iPad

PhoneBox has no app for them in the App Store. Its *browser panel* shows the same pages in Safari, over Wi-Fi. [How that works on an old iPhone](/guides/old-iphone/), and [on an iPad](/guides/old-ipad/).

## The first page

Under *Pages* there are more than 30 templates and about 170 widgets, and you drag them where you want them. That is the strong side of PhoneBox, and where an evening can go.

If you would rather not build anything, that is what [Dekko](/#install) is for. It reads your apps when you install it, and the phone has your keys, your song with its lyrics, your tasks, the volume and a clock. PhoneBox's own pages stay beside it. [Try it in the browser](/) first, no phone needed.

## Before you leave it on all day

- The phone stays on the charger, so [stop it at 80 percent](/guides/plugged-in/) if it can
- A bright picture that never moves can [burn into an OLED screen](/guides/burn-in/). PhoneBox can shift and dim its pages, under *Settings*, *General*
- Most old phones get no security fixes any more. [Clear it first](/guides/without-updates/)
