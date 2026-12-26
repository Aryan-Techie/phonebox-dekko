# Security

## Found a hole?

Please do not open an issue for it, because everybody can read those. Write to me in private: [report it here](https://github.com/Aryan-Techie/phonebox-dekko/security/advisories/new). Only you and I see it.

What helps: the version (`dekko --version`), the computer, and the steps. Leave out your tokens and the addresses of your calendars. If you want to be named when it is fixed, say so.

A fix comes as a new version, and the [changelog](CHANGELOG.md) says what was wrong. Only the newest version gets fixes, so update first: `dekko update`.

## What belongs here

Dekko runs as you, on your own computer, and a phone can open apps with it. These would be holes, for example:

- Another website, or another device in your network, can press Dekko's buttons, read its settings or run one of your commands
- Your Todoist token, a calendar's address or the link of a meeting gets to the phone, into a log or to anybody else
- `dekko update` installs something that does not carry Dekko's signature
- Something in a calendar, a song title, a task or a note runs on the computer or on the phone

If it is about the connection to the phone, pairing or the phone's app, it belongs to [PhoneBox](https://github.com/ersinkoc/phonebox).

## What Dekko does about it

- **New versions are signed.** The key is not on GitHub, so somebody who gets into the account cannot make a version that your Dekko would install. [How it works, and how to check one yourself](docs/UPDATING.md)
- **The settings page** answers this computer only, and only with a key that is made anew each time
- **No port is opened** for others unless you add an iPhone or iPad, and it asks before
- **Everything it sends and stores** is listed in [docs/PRIVACY.md](docs/PRIVACY.md)

You want to read the scripts before you run them? [install.sh](install.sh) for Mac and Linux, [install.ps1](install.ps1) for Windows. Neither asks for administrator rights.
