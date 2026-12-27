title: Dekko 1.10: updates you say yes to
heading: It asks before it changes
tab: Dekko 1.10: signed updates that ask first, and a way back
description: Dekko 1.10 shows what is new and waits for your yes. Every release is signed, a failed update puts the old version back, and dekko rollback goes back later.
short: What is new, then your yes, then a signed release. And a way back.
answer: Dekko never changes itself. From version 1.10 on, `dekko update` first shows what is new and waits for your yes. It takes only releases signed with Dekko’s key, and `dekko rollback` brings the version before back.
date: 2026-12-25
order: 9
shows: controls
next: one-real-phone dekko-1-9
---
A panel that starts your apps should not turn into something else overnight. So this version is about how a new one gets in.

## What you see

```sh
dekko update
```

It says which version came out, when, and what is different from yours. Then it asks. Anything but a yes leaves everything as it is.

The settings page has the same under *Version*: the news, and a button.

## What it checks

Each release now comes with a small file that says exactly what belongs to it, and a signature over that file. The key for the signature is not on GitHub. If somebody got into the GitHub account and put something else there, your Dekko would refuse it and say so.

## If it goes wrong

The version you have is kept. If the new one does not install, the old one comes back by itself. If it installs and you do not like it:

```sh
dekko rollback
```

Your shortcuts and settings stay as they are, both ways.

## Being told, if you want

Nothing looks for new versions by itself. There is a switch, *Look for new versions*. With it on, the settings page looks when you open it, once a day at most, and a small button there says when there is something. Nothing appears on the phone. The request goes to github.com and [says nothing about you](/privacy/).

## For people who change things

Dekko also got easier to extend. There are examples that work as they are, a schema for the settings, and [AGENTS.md](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/AGENTS.md), a page for coding agents: where things are, how to try a deck without touching yours, and what they have to ask you first.

## Good to know

- Going back works from the first update after 1.10. To 1.9 there is no way back
- With Homebrew only what runs goes back, because Homebrew keeps no older versions

You have Dekko already? `dekko update` brings 1.10 the way it always did. The one after that asks.
