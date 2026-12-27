title: Dekko 1.13: the AI agent that waits for you is on top
heading: The one that waits is on top
tab: Dekko 1.13: Claude Code and Codex sessions on an old phone or tablet
description: Dekko 1.13 has a page for AI agents. Who waits for you is on top, a tap shows its window, and rings show what is left of your five hours and your week. It began with a comment by somebody with a tablet from 2016.
short: Somebody put Dekko on a tablet from 2016 and asked for one more page. Here it is.
answer: Since version 1.13 Dekko has a page for AI agents such as Claude Code and Codex. It lists the sessions on your computer with the one that waits for you on top, a tap shows its window, and rings show how much of your five hour and weekly limits is used and whether the rest will last.
date: 2026-12-26
order: 11
shows: agents
next: dekko-1-9 ninety-one-phones what-a-big-post-does
---
On the second day of Christmas somebody called hello_humen [wrote to us on Reddit](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upo2cfghatg/). They had taken a seven inch Samsung tablet with 1.5 GB of memory, which had been lying around, and put Dekko on it. It ran. It was the first Android tablet we know of that did.

They also sent a list of what they missed. One line on it: they use several AI agents at once, and would like to see which one waits for them.

## What the page shows

![A phone screen. On the left a list headed Needs you, on the right rings for the five hours and the week of Claude and Codex](agents.webp "The Agents page")

The headline is made to be read from across the desk: *Needs you*, *Working*, *All done*. Below it are the sessions. The one with a question comes first, with the question and with how long it has been asking.

Beside them are your limits. A percentage alone says little, so each ring has a white mark for the time that has passed. Colour behind the mark means there is room. Colour ahead of it means the text beside it says when it will be full.

## And then they asked for the tap

A little later came one more idea, "no rush at all": a tap on a session could bring its window to the front. We were glad to read it, because that part was already built. It is what makes the page more than a display.

It is also what took longest. A window is easy to find when the agent was started in it. But many people run theirs in tmux or in herdr, where a session belongs to no window at all. So Dekko asks those two which pane it is, has them turn to it, and brings the terminal to the front that shows them.

## What real sessions taught us

With invented data the page looked fine. With real sessions three things were wrong. A question somebody had left open since yesterday stood above one from five minutes ago. And a session that had long finished counted as working, because a server it had started was still running. Now old questions come after new ones, and a server in the background is no news.

The third thing came shortly before the release. All tests were green, and then we tried the tap with two real terminal windows. Nothing came to the front. Terminals on a Mac start their shell through a small system program called `login`, which does not tell everybody who started it, and there Dekko lost the trail. Now it finds its way past it.

## The other things from that list

- Films in players such as Nuvio no longer open the Music page. You can name more apps to leave out
- The installer says that PhoneBox brings its own new versions by itself, and where to turn that off
- [The setup guide](https://github.com/Aryan-Techie/phonebox-dekko/blob/main/docs/SETUP.md) says what to do when the phone does not find the computer after a change of Wi-Fi

The page is off until you switch it on: `dekko settings`, *AI agents*. [More about it, and about other ways to notice a waiting agent](/guides/ai-agents/).

What nobody has tried yet: the tap with the tabs of iTerm and Terminal, and on Windows with a real agent. If you do, [please say how it went](https://github.com/Aryan-Techie/phonebox-dekko/issues/new?template=it-works.yml). As you see, it gets read.
