# Design

Dekko sits at the edge of your view while you work on something else. That decides nearly everything: it has to be read in a glance, used without looking twice, and otherwise stay quiet.

1. **One job per screen.** Shortcuts opens things, Tasks shows what is due, Music plays. Nothing is on a page because there was room.
2. **Glance first, touch second.** The one thing a page is for is its largest thing: the clock, the cover, the sung line.
3. **Black is the background.** Not dark grey: black. On an OLED screen the panel has no edge, and at night it does not light the room. A theme may choose otherwise; it is then the user's desk that decides.
4. **Follow the finger.** Whatever is dragged moves with the finger from the first pixel, and can be sent back halfway.
5. **Say it happened.** Every tap changes something at once. What takes the computer a moment shows as done and is corrected if the computer disagrees.
6. **Nothing for decoration.** Colour means something. Movement shows where a thing came from or went.

## Size

`1rem` is a tenth of the screen's height, or a twentieth of its width on squarer screens. All sizes are in rem, so one layout fits every phone. Values below are in rem, with the px they make on a 780×360 screen, where 1rem is 36 px.

| | rem | px | Used for |
|---|---|---|---|
| `--gap` | .3 | 11 | Between cards and around them. The same everywhere, so the cards read as one grid |
| `--radius` | .46 | 17 | Cards |
| Popup | .62 | 22 | Half its height, so it is a pill |
| Icon corner | 22.5 % | | The usual shape of an app icon |
| Icon | up to 2 | 72 | A fifth of the height, or less when a row is full |
| Buttons for a thumb | 1.2 and more | 43 | The smallest thing that does something on its own |

**Three shapes.** The first layout is for a phone on its side. Tablets are squarer and get larger icons and words, so that no third of the screen stays empty (`max-aspect-ratio: 8/5`). A screen that stands has a layout of its own (`orientation: portrait`), and there 1rem is a tenth of the width. It is not the first one squeezed: Shortcuts becomes a home screen with three columns, Tasks puts Today above Inbox, Music lays the volume under the song, because a thumb is there.

**Two halves.** A tablet lying down is as wide as two phones that stand, and standing up as high as two that lie. So it shows two pages, each in the layout it has on such a phone, and nothing new had to be drawn. It begins at 900 by 620 pixels, either way up, which an iPad mini has in Safari even with its bars; a smaller tablet keeps one page with larger icons. The second page has round corners on the side of the first, and no line between them.

**Edges.** On Android the pages go beside the camera, because black hides it. An iPhone or iPad tells how much its notch, its status bar and the line at the bottom need; everything but the backdrop of Music keeps out of that, and the island grows by it, so that it hangs from the notch.

**The island** is the one thing that lies on every page: .88 rem high at the upper edge, black in every theme, with the song, the time and the microphone in this order. One shape for all three, because three would be a row of badges. Each part is there only while it is true, and has its own tap. Red stays red: the light for the microphone is a red spot in it, and the whole island is red while there is nothing else in it. Tasks, Agents and Stopwatch have their headings up there, so they move down by .52 rem while a song hangs over them. Controls and Standby do so for anything that is in the island, because it stays above them too. It opens for four seconds to say the name of a new song, but never during a call. A timer has a slice of a circle there in place of the clock, and the minutes that are left. At zero its part turns green, large for half a minute and small until somebody answers. The red light stays in it all the while: nobody should miss that a microphone is on. Held, the light fills the whole screen, for a call. There red is live and black is muted, and never the other way round, on any page: the same red must not mean two things. On a tablet with two pages it hangs over the left one, or over the upper one when the tablet stands.

**A tap starts.** On the stopwatch nothing is asked before it runs, and nothing is selected that could stay behind and surprise the next one. What it was for can wait; the minute that passes cannot. A hold means another time, everywhere on that page.

## Type

The phone's own font: Roboto on Android, San Francisco on Apple devices. It is sharp, familiar, and needs no download. A Google font can be [switched on](CONFIGURATION.md#general).

| | rem | px | weight | |
|---|---|---|---|---|
| Clock | 2.05 | 74 | 600 | Letters closer by .045 em, numbers of equal width, so it does not move when a minute passes |
| Lyrics | .56 | 20 | 800 | Read from an arm's length away |
| Page title, count | .58 | 21 | 700 | |
| Task, event | .4 to .46 | 14 to 17 | 500 to 600 | |
| Label | .36 | 13 | 600 | |
| Small print | .26 to .29 | 9 to 10 | 500 to 600 | Only for what you may miss: a date, a project, a time left |

Size and weight carry the order. There are three shades of text and no fourth: white, 62 % and 42 %.

## Colour

| | | |
|---|---|---|
| `--bg` | `#000000` | |
| `--card` | `#1c1c1e` | Cards, the dock |
| `--raised` | `#2c2c2e` | What lies on top of a card: the task menu |
| `--pressed` | `#3a3a3c` | Under a finger |

Accents each keep one meaning: green for go, on and joined; red for overdue, recording and right now; orange for soon; blue for chosen; purple, indigo, yellow and cyan only to tell neighbours apart, as the four rings do.

**Themes** change the values, not the meanings. A theme names a background, a foreground and accents; the shades between are mixed from the first two (8 % for a card, 14 % raised, 21 % pressed), so seven dark themes and a light one need no rules of their own. What is drawn on a cover stays white on dark in all of them.

**A picture behind the pages** is a guest: the words come first. It is dimmed towards the theme's background until they are easy to read, and a card covers two thirds of what is left.

**Music** takes its colours from the cover. The cover is drawn once into a canvas of 96×54 px, blurred by making it tiny and large again, darkened to 52 %, and laid over with 60 % of its own average colour. That last step is there because dark yellow looks olive; with it a cover keeps one mood. After that it is a still picture and costs nothing.

## Movement

| | | |
|---|---|---|
| `--glide` | `cubic-bezier(.2, .9, .25, 1)` | Things that stop where they should: layers, layouts |
| `--spring` | `cubic-bezier(.2, .9, .25, 1.2)` | Small things that may go a little too far: icons, dots, ticks |
| Layer comes to rest | 220 ms + 200 ms × the way left | A long way takes longer, so the speed feels the same |
| Popup | 550 ms | Rises, then opens to its words after 360 ms |
| Lyrics | 700 ms | Slow on purpose: a line should arrive, not jump |

Only `transform` and `opacity` move on pages. There is no live blur and no mask, because an old phone drops frames on both; far lyrics fade by a fixed opacity per line instead. The bars of the island move in steps, all five at once, eight times a second and less often once nobody has touched the phone for half a minute. Gliding, they took ten times the power of the rest of the page: what costs is each time the phone draws. On a page nobody sees they stand still. Three small boxes do change size: the volume line under a finger, a popup as it opens, and the room above a list pulled down.

## Touch

| | | Why |
|---|---|---|
| A key looks pressed after | 70 ms | A flick to the next page starts on some icon. Without the wait that icon would flash |
| A press may wander | 12 px | More, and it was a swipe |
| A hold counts after | 480 ms | With a short buzz, so you can lift your finger |
| A swipe is vertical when | 10 px far and 1.3 times taller than wide | |
| A layer opens when let go | above .15 px/ms, or past 25 % of the height | A flick is enough, and so is a slow drag |
| Dragging the volume or the song starts from | where it is | Not from where the finger lands. Only a tap on the song's bar jumps there |
| A pull refreshes when | past 25 % of the height, 130 px at most, then let go | A ring fills with the way, and a buzz says that it is enough. Pushed back, nothing happens. Controls does not open from Tasks, so the two are never mixed up |
| The bar between the lists moves after | 260 ms, with a buzz | A tap, or a finger on its way to another page, moves nothing |
| Lines follow the song again | 4 s after you let go | |

**Tap** does the likely thing, **hold** the second or stronger one: quit instead of open, a menu instead of the task. What cannot be undone asks once more or waits: *Sleep* wants a second tap within 3 s, a ticked task waits 6 s.

Neighbours are always on the same side. Tasks is left, Music right, Controls above and Standby below, so the hand learns the way.

## Drawings

All made for this project on a grid of 24, line 2 (1.7 on icon tiles), round ends. Icons of real apps are never redrawn or shipped: they are read from your computer. The ones in the demo are invented. The pictures in the README and the phone on the website show a few real ones, to show what it looks like on a desk. Those of the website are in `site/tiles` and are not part of what is installed.

## When you add something

- Would you miss it from two metres away? Then it needs no accent and no movement.
- Does it need an explanation? Then it is two things.
- Does it still move well on the oldest phone you can find?
