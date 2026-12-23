# Setting up

## 1. PhoneBox

Install [PhoneBox](https://github.com/ersinkoc/phonebox) on the Mac and its app on the phone, and connect the two. Its own pages should show on the phone before you go on. Then:

- For Music: `brew install nowplaying-cli`. Without it PhoneBox sees only the Music and Spotify apps.
- For the weather on Standby: set your place in PhoneBox's settings.

## 2. Dekko

```sh
git clone https://github.com/Aryan-Techie/phonebox-dekko
cd phonebox-dekko
./dekko settings
```

Pick your apps and websites on the page that opens, and press *Apply*.

By hand it is `./dekko install`. The first run only makes `~/.config/dekko/config.json`. Put your own apps and sites in it ([every setting](CONFIGURATION.md)) and run `./dekko install --recommended`.

*Set PhoneBox's display to suit* on the page, or `--recommended` by hand, also sets the PhoneBox display settings Dekko looks best with: the black theme, a hidden page bar, pages that go round, full width beside the camera, Shortcuts as the home page, and PhoneBox's own "session finished" message off, because Dekko shows one. Uninstalling puts your old values back. Leave it out to keep PhoneBox as it is.

Keep the folder: you need it to change, update or uninstall.

## 3. Permissions

macOS asks the first time something needs one. If you said no by accident, change it in *System Settings > Privacy & Security*.

| macOS asks | For | Why |
|---|---|---|
| **PhoneBox** or **dekko-mac** wants to control your browser | Websites | To find a site's tab, show it, or close it; and to know which dots to light |
| **PhoneBox** wants to control System Events | Tapping an app that is in front | macOS lets only System Events hide another app |
| **PhoneBox** wants to control Finder | Holding the Finder icon | To close its windows |
| **Dekko Meetings** wants your calendars | Meetings | Reads the coming week. Never writes |
| **Dekko Recorder** wants to record the screen and use the microphone | Screen recording | The microphone is optional: `recorder.microphone` |

Rebuilt programs have to ask again. Dekko only rebuilds one when its source changed.

## Tasks

1. Copy your token from Todoist: *Settings > Integrations > Developer*.
2. Run `./dekko token` and paste it. It is saved in `~/.config/dekko/todoist-token`, readable only by you.
3. Set `"tasks": { "enabled": true }` and run `./dekko install`.

## Meetings

Set `"meetings": { "enabled": true }` and run `./dekko install`. It shows the calendars of the Mac's Calendar app. To choose or group them:

```json
"meetings": {
  "enabled": true,
  "calendars": [
    { "name": "Work", "include": ["Team", "Shifts"] },
    { "name": "Home", "include": ["Family"] }
  ]
}
```

`include` takes names of calendars or of whole accounts, as Calendar shows them. Each group is a card of its own on Standby; swipe between them.

## Do Not Disturb

macOS gives this switch only to the Shortcuts app, so you make a small shortcut once:

1. Open *Shortcuts*, make a new shortcut and call it `Toggle Do Not Disturb`.
2. Add the action **Set Focus**: *Toggle* *Do Not Disturb*.
3. Add **Get Current Focus**, then **Stop and Output** with its result. This is how the phone learns whether it is on. Without it the button still works but cannot show the state.
4. Set `"controls": { "focusShortcut": "Toggle Do Not Disturb" }` and run `./dekko install`.

## Lock

*Lock* shows the login screen at once. *Screens off* only turns the screens off; whether that locks the Mac is up to *System Settings > Lock Screen*.

## Updating

```sh
git pull
./dekko install
```

Running it again is always safe: it changes only what is different.
