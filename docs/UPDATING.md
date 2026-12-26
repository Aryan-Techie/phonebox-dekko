# New versions

Dekko never changes itself. You ask whether there is something new, it shows you what, and it waits for your yes.

```sh
dekko update --check     # only says what is new
dekko update             # says what is new, asks, and brings it
dekko rollback           # goes back to the version before the last update
```

Or on the settings page, under *Version*: *Look for a newer one*. It shows the same news and has a button to get it.

## Being told

Nothing looks for new versions by itself. If you want to be told, switch on *Look for new versions* on the settings page, or set

```json
{ "updates": { "check": true } }
```

Then the settings page looks when you open it, once a day at most, and a small button beside its title says when there is something. `false`, the default, switches it off again. There is no message on the phone, and nothing runs in the background for this.

Looking fetches two small files from `github.com`. The request says that it comes from Dekko, and holds no version, no number and nothing about you. As with any request, GitHub sees your internet address.

## What happens after your yes

1. `release.json` of the newest release says which version it is, and `release.json.sig` proves that it is Dekko's. The key for that is not on GitHub: someone who gets into the GitHub account cannot make a version that your Dekko would install. Its other half came with the Dekko you have, in `src/dekko/release.pub`.
2. PhoneBox has to answer. If it does not, nothing is begun.
3. The new version arrives, and has to be exactly what the signed file names.
4. The version you have is kept.
5. The new one is installed the way `dekko install` does it. Your settings, icons and token are not touched.

If the new version does not install, the one from before comes back by itself, and Dekko says why. If your computer goes off in the middle, `dekko update` finishes it. If `dekko` does not even start any more, run the line you installed it with again: your settings are in another folder. That line trusts GitHub, as it did the first time. The signature is only checked by a Dekko that is already there. An older version is never offered as a newer one.

| You got Dekko with | What arrives, and what it is compared with | Kept for going back |
|---|---|---|
| `install.sh`, or git on a Mac or on Linux | A git commit. Its number is in the signed file | By git, in the same folder |
| `install.ps1` on Windows | An archive. Its SHA-256 is in the signed file. If it needs another Python, that comes from python.org and is compared with a SHA-256 in the archive | A copy in Dekko's data folder |
| Homebrew | What `brew upgrade dekko` brings. Dekko compares it, file for file, with the signed archive before it starts any of it. Homebrew has a new version some hours later | A copy in Dekko's data folder |

An iPhone, an iPad or another browser, and PhoneBox's app on Android, have nothing of Dekko to update: they show the pages that the computer has.

**With Homebrew there is one thing Dekko cannot prove:** the [formula](https://github.com/Aryan-Techie/homebrew-tap) that says how to install it. Homebrew runs that itself, before Dekko can look at anything, and it is on GitHub. That is so with every tap.

If you have changed files in Dekko's folder, made commits there or are on another branch, Dekko leaves the folder alone and says so.

## Going back

`dekko rollback` brings the version before the last update, without the internet, except on Windows if the Python of that version is gone. It goes back one step. Your settings stay. If the older version does not know a setting you have made since, it says which one, and the newer version stays until you take it out.

It also works if PhoneBox has become newer than what that version was tested with. If you have made commits in Dekko's folder since the update, Dekko does not touch them and says so.

The settings page then no longer mentions the version you left, unless you press *Look for a newer one*. `dekko update` still offers it.

With Homebrew only what runs goes back, and what is on the phone. The command `dekko` stays the newer one, because Homebrew keeps no older versions, and the next `dekko install` or *Apply* brings the newer one again.

The first version that can go back is 1.10.0: from there on, each update keeps the one before.

## In a script

`dekko update --yes` asks nothing. `dekko update 1.11.0 --yes` takes this version or none. Without `--yes`, and with nobody there to answer, nothing is changed and the command fails.

`dekko status --json` has the newer version under `newer` if the last look found one. It asks nobody.

## Checking a release yourself

With OpenSSH 8.1 or later, in a folder with the three files of the release:

```sh
sed 's/^/dekko /' path/to/dekko/src/dekko/release.pub > known
ssh-keygen -Y verify -f known -I dekko -n dekko-release -s release.json.sig < release.json
shasum -a 256 dekko-*.zip      # compare it with sha256 in release.json
```
