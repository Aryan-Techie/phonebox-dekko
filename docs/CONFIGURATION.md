# Configuration

The easy way is `./dekko settings`, a page in your browser with a preview of the phone. It runs only while it is open and only on your Mac. It writes the file below, keeps what you wrote there by hand, and saves the version before as `config.before.json`.

Everything is in `~/.config/dekko/config.json`. Leave out what you do not need: the value in the table is used instead. Run `./dekko install` after a change. A mistake is named with its place, and nothing is installed.

## General

| Setting | Default | |
|---|---|---|
| `phonebox` | `"http://127.0.0.1:8765"` | PhoneBox's address on this Mac. Other computers are refused |
| `clock` | `"12h"` | or `"24h"` |
| `locale` | `"en-GB"` | How dates are written, as a language tag |
| `font` | `null` | `null` uses the phone's own font. The name of a [Google font](https://fonts.google.com), such as `"Inter"`, makes the phone load it from Google |
| `browsers` | `["Google Chrome"]` | Your Chromium browsers, by the name of the app. The first one opens the sites that name no other |

## Shortcuts

`shortcuts.grid` holds up to 12 items, `shortcuts.dock` up to 6. An item is an app or a site:

```json
{ "name": "Notes", "app": "Notes" }
{ "name": "Mail", "url": "https://mail.example.com/inbox", "match": "mail.example.com" }
```

| In an item | |
|---|---|
| `name` | The words under the icon |
| `app` | An app's name, path or bundle id. Web apps you installed from a browser count as apps |
| `url` | A site. A tap shows its tab, or opens it. A hold closes that one tab |
| `match` | A part of an address that means "this site is open", wherever it stands in the address. Left out, every page of the same site at or below the path of `url` counts |
| `browser` | The browser for this site, if not the first of `browsers` |
| `icon` | The path of a picture of yours: PNG, ICNS, JPEG or WebP, any size. Mostly easier: the icons folder, below |
| `glyph` | One of the drawings below, on a coloured tile |
| `colours` | The tile's two colours, top and bottom: `["#5e5ce6", "#3634a3"]` |

Apps bring their own icon. A site without a picture or `glyph` shows its first letter.

### Your own icons

Put a picture with the shortcut's name into `~/.config/dekko/icons`, such as `GitHub.png` or `Safari.icns`, and run `./dekko install`. It is cut to its visible edge and resized, so icons from different places sit in one line. It goes before the app's own icon and before a `glyph`; only `icon` goes before it. `./dekko icons` says where each icon comes from, and `./dekko icons --open` opens the folder and [macOSicons](https://macosicons.com).

macOSicons is a good place to look, above all for sites: thousands of icons in the shape macOS uses, made by its community. They belong to the people who made them and are [free for personal use](https://macosicons.com/terms). That is why Dekko does not ship any or fetch them for you, and why you should ask the maker before you publish pictures or a copy of your deck with them. Dekko has nothing to do with macOSicons.

**Drawings:** `message` `chat` `mail` `globe` `terminal` `code` `notes` `calendar` `tasks` `music` `photos` `folder` `pen` `book` `sliders` `cloud` `chart` `camera` `home` `heart` `pin` `bag` `game` `feather`

The drawings of the pages themselves work too: `speaker` `muted` `moon` `capture` `record` `lock` `screens` `power` `laptop` `headphones` `monitor` `star` `inbox` `check` `arrow` `repeat` `flag` `today` `sun` `sofa` `nextweek` `nodate` `done` `open` `refresh` `play` `pause` `previous` `next` `lyrics` `bell` `spark` `video` `clock` `alert`

## Parts you can switch on

| Setting | Default | |
|---|---|---|
| `tasks.enabled` | `false` | The Tasks page. Needs a [Todoist token](SETUP.md#tasks) |
| `meetings.enabled` | `false` | Meetings on Standby, and a popup before one starts |
| `meetings.calendars` | `[]` | Groups of calendars: `{ "name": "Work", "include": ["Team"] }`. Empty shows all of them together |
| `meetings.minutesBefore` | `2` | When the popup comes. `0` turns it off |
| `meetings.links` | `[]` | More video calls to recognise: `{ "name": "Huddle", "host": "huddle.example.com" }`. Meet, Zoom, Teams, Webex, FaceTime, Whereby and Jitsi are known |
| `recorder.enabled` | `false` | The Record button. Needs macOS 15 |
| `recorder.folder` | `"~/Movies"` | Where recordings go |
| `recorder.microphone` | `true` | Record your voice as well |

## Mac controls

| Setting | Default | |
|---|---|---|
| `controls.hideOutputs` | `[]` | Sound outputs you never use, by a part of their name |
| `controls.screenshot` | `"macos"` | `"macos"` opens the Mac's own screenshot tool. An app link starts another one, for example `"shottr://grab/area"` |
| `controls.screenshotFolder` | `"~/Desktop"` | What a hold on Screenshot opens |
| `controls.focusShortcut` | `null` | The name of your [Do Not Disturb shortcut](SETUP.md#do-not-disturb). `null` hides the button |

## Music

| Setting | Default | |
|---|---|---|
| `music.lyrics` | `true` | The Lyrics button. It asks LRCLIB, only while the lyrics are open |
| `music.openPage` | `true` | Go to Music when music starts |
| `music.coverSearch` | `null` | A country code such as `"US"` looks covers up in Apple's song search. `null` uses the picture the player gives |

## Standby and popups

| Setting | Default | |
|---|---|---|
| `standby.onLock` | `true` | Show Standby while the Mac is locked |
| `standby.quotes` | `"built-in"` | or your own: `[["Text", "Who said it"]]`. An empty list `[]` shows none |
| `popups.sessions` | `true` | Say when an AI session has finished |

## Your own popups

Anything on your Mac can show one, through PhoneBox's push API:

```sh
curl -H 'Content-Type: application/json' http://127.0.0.1:8765/api/push/dekko-notify -d '{
  "id": 1, "title": "Backup finished", "text": "212 GB in 14 min", "badge": "done",
  "details": [["Drive", "Attic"], ["Errors", "0"]]
}'
```

`badge` is `done`, `video`, `alert` or left out. `ms` is how long it stays (10000). Use a new `id` each time, so the same words can show twice.
