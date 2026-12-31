title: How to approve Claude Code from your phone
tab: Approve Claude Code and Codex from your phone: four ways
description: Claude Code stops and asks before it runs a command, and nobody is looking. Four ways to tap Allow or Deny on a phone, from Anthropic's own Remote Control to an old Android phone beside the keyboard, and what each one sends where.
short: Allow or Deny on a phone: Anthropic's own way for when you are out, an old phone for when you are at the desk, and two more.
answer: If you want to walk away from the computer, use Anthropic's own Remote Control with the Claude app: it does the most. If you sit at the desk and only want to stop missing the question, an old Android phone beside the keyboard shows the command with Allow and Deny, without an account and without a server.
date: 2026-12-31
order: 2
shows: agents
next: ai-agents stream-deck second-monitor
---
## The four ways

| | Where you can be | What it needs | Where the question goes |
|---|---|---|---|
| [Remote Control](https://code.claude.com/docs/en/remote-control) in Claude Code | Anywhere | The Claude app and a Pro, Max, Ultra, Team or Enterprise plan. Not with an API key | Through Anthropic, which also keeps the transcript of the session |
| [claude-remote-approver](https://github.com/yuuichieguchi/claude-remote-approver) | Anywhere | Node.js and the free ntfy app | Through ntfy.sh, or an ntfy server of your own |
| An old Android phone with PhoneBox and [Dekko](/) | At the desk, or at home on your Wi-Fi | An Android phone you no longer use | From your computer to your phone |
| [agentsd](https://github.com/paultyng/agentsd) | At the desk | A Stream Deck, a Mac and Node.js | Stays on the Mac |

Except for the subscription and the Stream Deck, all of it is free. As of December 2026.

## If you leave the desk: Remote Control

It comes from Anthropic itself and is more than two buttons: you see the whole session on the phone and can write to it. Type `/remote-control` in a session, open the Claude app, and it is there, on an iPhone as well as on Android. For a push message whenever something needs you, run `/config` and switch on *Push when actions required*.

Two things to know. The computer has to stay on, because the session still runs there. And while it is connected, the transcript is stored on Anthropic's servers, so that it can follow you from one device to the next.

It is for Claude Code only. Codex is not in it.

## If you sit at the desk: an old phone

Then the question is not far away. It is behind three other windows. What helps is a screen that is always in sight, and an old Android phone is one.

![What Claude Code wants to run in the project recipe-site: npm run build and npm run deploy. Below it are the buttons Deny and Allow](allow.webp "It comes up over whatever page is there")

The command comes up in full, over whatever the phone shows. *Deny* works at once, and what can change something needs a second tap on *Allow*. If nobody taps within a minute and a half, you are asked in the terminal as always.

1. [Install PhoneBox and Dekko](/#install) and connect the phone, with a cable or over Wi-Fi
2. Type `dekko settings` and go to **AI agents**
3. Switch on **Allow or deny Claude Code on the phone**, the one for Codex, or both. It works at once
4. For Codex, type `/hooks` in a new session and trust the hook. It wants that once

PhoneBox does the asking. It adds a hook to the settings of Claude Code or Codex, leaves yours alone, and keeps a copy of the file from before. No account is needed, and no server of ours or anybody else's is in between.

**What it cannot do:** it needs PhoneBox's Android app, so an iPhone or iPad alone gets no questions. It has two buttons, not the whole conversation. And it is meant for home, not for the train.

The rest of the time the same phone shows [which session waits, which one works and what is left of your limits](/guides/ai-agents/), next to your apps, your music and a clock.

## With a push message or a Stream Deck

**claude-remote-approver** sends each question to your phone as a notification with *Approve*, *Always Approve* and *Deny*. The way there is ntfy.sh, a public service, under a long random name that only you know. If that is not enough for you, it also works with a server of your own.

**agentsd** puts every session on a key of a Stream Deck, and you answer with a press. It is for the Mac only, and you build it yourself. If you do not have a Stream Deck yet, [this is what else could take its place](/guides/stream-deck/).

## Before you tap Allow

- **Read the command.** That is why it is asked. A small screen makes it easy to tap out of habit
- **Think of who can reach the phone.** Whoever can tap *Allow* there can let the agent go on
- **Fewer questions are better than faster answers.** What is always fine, such as running your tests, you can allow for good: type `/permissions` in Claude Code. Then only the questions are left that deserve a look

## Which one?

- **You want to go for a walk while it works:** Remote Control
- **You use an API key, or work through Amazon Bedrock or Google Cloud:** Remote Control is not for you, the others are
- **You keep missing the question at your own desk:** the old phone
- **You have a Stream Deck and a Mac:** agentsd
