title: An old phone beside Omarchy
tab: Omarchy and Hyprland: an old phone as a touch panel
description: Put an old Android phone beside an Omarchy or Hyprland computer: it wears your theme, shows what runs and brings your windows back. What to install, step by step.
short: It wears your theme and changes when you change it. What to install, step by step.
answer: Dekko was made to feel at home on Omarchy. Change the theme, and the phone changes with it. Tap an icon, and the window comes from whatever workspace it is on.
date: 2026-12-25
order: 13
shows: theme
next: stream-deck-linux now-playing microphone
---
## What it does there

- **It wears your theme.** Change it in Omarchy, and the phone changes at the same moment: the colours, and your wallpaper behind them, dimmed so that every word stays easy to read. It works with pywal’s colours as well.
- **It knows your windows.** A dot shows what is running. Tap to go to its window, on whichever workspace it is, tap again to go back to where you were. Hold to close it.
- **Websites are windows.** A site you put on the phone opens as an app of its own, as Omarchy’s web apps do.
- **Your music, volume, tasks and meetings** are there as on a Mac, with a light that says which app uses the microphone.
- **It rests when you do.** When Hyprland says you are away, the phone becomes a clock.

![An Omarchy desktop goes through five themes, and the phone below it changes with each](loop-omarchy.webp "One change of theme in Omarchy, and the phone turns with it. Recorded on Omarchy 4.6 with the phone’s page below")

It also has [a small widget for the bar](https://github.com/AROICE-HQ/omarchy-dekko) that shows whether the phone is there.

## Install it

1. Install [PhoneBox](https://github.com/ersinkoc/phonebox/releases) on the computer and its app on the phone, and connect the two by cable or Wi-Fi.
2. In a terminal:

```
curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
```

3. A page opens in your browser. Pick your apps, put them in order and press Apply.

It needs `python3`, `git`, `pactl` and `systemd`, which Omarchy has. For music it uses `playerctl`.

## Take it off again

`dekko uninstall` puts PhoneBox back as it was and removes the two services it added. Your settings stay, in case you come back.

## Other desktops

Sway and [KDE Plasma](/guides/kde-plasma/) work the same, and so does [GNOME](/guides/gnome/) with a small extension. [What works where](/features/#desktops)

It was tried on one laptop with Omarchy. If something is odd on yours, [say so](https://github.com/Aryan-Techie/phonebox-dekko/issues): that is how the light for the microphone and the resting screen came to be.
