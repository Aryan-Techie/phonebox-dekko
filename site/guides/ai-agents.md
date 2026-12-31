title: How to see which AI agent waits for you
tab: See which AI agent waits for you: Claude Code, Codex and your limits
description: You run three coding agents and one of them has been asking a question for ten minutes. Four ways to notice, from Claude Code's own notification to a phone beside the keyboard, and how to keep the five hour and weekly limits in sight.
short: One of them has asked a question ten minutes ago. How to notice, and how to see what is left of your limits.
answer: For one session, switch on a notification in Claude Code itself. For your limits in the menu bar, take CodexBar. If you run several agents at once, a screen of its own is worth it: Dekko lists them on an old phone, puts the one that waits for you on top, and a tap shows its window.
date: 2026-12-26
order: 2
shows: agents
next: approve-claude-code next-meeting second-monitor
---
## Why they wait unseen

Unless you told it otherwise, an agent asks before it changes a file or runs a command, and then it does nothing until you answer. It asks in a window that is behind three others. With one session you notice. With four you find out when you wonder why it takes so long.

The other thing you find out too late is the limit. Claude's paid plans have [a session limit that resets every five hours, and weekly limits](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work) on top. You can look them up, if you think of it.

## Four ways to notice

| | Shows who waits | Shows limits | Where |
|---|---|---|---|
| [A hook in Claude Code](https://code.claude.com/docs/en/hooks-guide) | Yes, as a notification | No | Mac, Windows, Linux |
| [CodexBar](https://github.com/steipete/CodexBar) | Not what it is for | Yes, for a long list of providers | The menu bar of a Mac, or a Linux desktop |
| [ccusage](https://github.com/ccusage/ccusage) | No | Tokens and costs by day, week or session | A terminal |
| [Dekko](/) | Yes, all of them in one list | Yes | An old phone or tablet beside the keyboard |

All four are free, and they do not get in each other's way.

## With one session: a notification

Claude Code can run a command of yours whenever it waits for input or for a permission. The event is called *Notification*, and [its guide](https://code.claude.com/docs/en/hooks-guide) has lines to copy for all three systems. It takes five minutes and nothing new to install.

What it cannot do: a notification is usually gone after a few seconds. If you were getting coffee, you are back where you were.

## With several: a list that stays

![A phone screen. On the left a list headed Needs you: recipe-site asks whether it may change 3 files, two other sessions work, one is finished. On the right rings for the five hours and the week of Claude and Codex](agents.webp "The Agents page")

Dekko's Agents page keeps all of them in sight on a phone you no longer use:

- **Who waits for you is on top**, with the question and for how long
- Then who failed, who works and on what, and who is done. What has been quiet for longer rests at the bottom, or leaves the page after as many minutes as you like
- **A tap shows its window.** If it runs in [tmux](https://github.com/tmux/tmux) or [herdr](https://herdr.dev), the right pane, too
- **A hold shows the details:** the model, the last step, and how full its context is
- On every other page a small pill says *needs you*, and you swipe it away or tap it

The sessions are found by [PhoneBox](/guides/phonebox/), the program Dekko runs on. It reads what they write on your computer. No account is needed for that, and nothing about it goes to us: there is no server.

## OpenCode, Cursor, Copilot and others

Claude Code, Codex and Grok are on the page by themselves. The others are off until you say so in PhoneBox's own settings, under *General*: *Show OpenCode sessions*, *Show Cursor sessions* and so on for Antigravity, Copilot, Kiro, Cline and more.

![Two sessions of OpenCode and one of Claude Code. On the right the limits of Claude, OpenCode Go and Copilot](agents-opencode.webp "OpenCode beside Claude Code, with three limits")

For OpenCode there are three things to know:

- **Which session works and which is done, yes. That one waits for you, no.** PhoneBox does not know it. It can show OpenCode's permission prompts on the phone, though, if you switch that on
- **A tap shows the details, not the window,** because PhoneBox does not know which window a session runs in
- **The limits of OpenCode Go** need its API key, and a tick, in the same settings under *AI quotas*. PhoneBox asks opencode.ai with it, and never sends it to the phone

## Two checkouts of one project

"Claude needs you" says little when two windows have the same project open. So the project and its Git branch stand beside every session. A worktree has the name of the repository it belongs to, whatever its folder is called.

![Two sessions work on recipe-site and both wait. Under one stands new-search, under the other main](agents-branch.webp "The same project two times, told apart by the branch")

This works on a Mac and on Linux. If your projects are in Documents, Desktop or Downloads on a Mac, choose it under *Git branch* in the settings, because macOS asks you before a program reads there. Windows does not tell a program which folder another one works in, so there is no branch there.

## Will the week last?

A percentage alone does not say much. 80 percent on the last day is fine, 80 percent on Tuesday is not. So each ring has **a white mark for the time that has passed**. If the colour is behind the mark, you have room. If it is ahead, the text beside it says when it will be full at this pace.

You choose whether the rings fill up or empty, and what is left out: one account, one agent, or the week.

## On a tablet

An old tablet shows two pages at once, so your apps stay where they are. In the settings, under *On a tablet*, choose Agents as what stands beside them.

![A tablet's screen. On the left rows of app icons, on the right the list of sessions over the rings of the limits](tablet-agents.webp)

## How to switch it on

1. [Install Dekko](/#install), if you do not have it. An old Android phone, an iPhone or an iPad will do. [Look yours up](/phones/)
2. Type `dekko settings`, open **AI agents** and switch the page on
3. Press **Apply**. The page is to the right of Music

## Can you answer on the phone?

Yes, if it is an Android phone or tablet with PhoneBox's app. When Claude Code or Codex asks whether it may run something, the project and the whole command come up over every page, with *Deny* and *Allow*.

![What Claude Code wants to run in the project recipe-site: npm run build and npm run deploy. Below it are the buttons Deny and Allow](allow.webp "It comes up over whatever page is there")

1. Type `dekko settings` and go to **AI agents**
2. Switch on **Allow or deny Claude Code on the phone**, or the one for Codex. It works at once
3. Codex wants you to trust the hook once: type `/hooks` in a new session

PhoneBox does the asking. It adds a hook to the settings of the agent and keeps a copy of the file from before. What can change something needs a second tap. If nobody taps within a minute and a half, you are asked in the terminal as always.

On an iPhone or iPad alone this does not work, because PhoneBox asks only while its Android app is connected. There a tap on the session still brings its window to the front. And think of who can reach the phone: whoever can tap *Allow* there can let the agent go on.

For OpenCode, Cursor and others the switches are in PhoneBox, under *Settings, General, AI coding agent permission prompts*. [Its guide](https://github.com/ersinkoc/phonebox/blob/main/docs/GUIDE.md#ai-agent-permission-prompts) has the details.

A session in the cloud or on another computer is not in the list.

[Try the page in the browser](/features/#agents), with invented sessions.
