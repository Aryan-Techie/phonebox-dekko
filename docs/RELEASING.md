# Making a release

For the maintainer. Nothing here runs by itself, and no script publishes anything.

A release is what `install.sh`, `install.ps1` and `dekko update` bring to people. `main` is not: it may be ahead, for example with a new page of the website.

## Once: the key

```sh
python3 tools/release.py key
```

It makes `~/.config/dekko-release/key`, asks for a passphrase, and writes the public half to `src/dekko/release.pub`.

- **Keep a copy** where this computer cannot lose it, such as a password manager. Without the key no Dekko takes another update, and everybody has to install anew
- **Never** put it on GitHub, also not as a secret of an Action. That it is not there is the point: a stolen GitHub account cannot reach anybody's computer
- `ssh-keygen -p -f ~/.config/dekko-release/key` changes the passphrase
- **Another key:** `python3 tools/release.py key` makes a second one, and from then on both sign. Each Dekko needs only one of them that it knows. Keep signing with both for a year or more: whoever has not updated since knows only the old one, and would be told that the release is not Dekko's
- **If the old key got into wrong hands,** do the same at once, and take its line out of `src/dekko/release.pub`. Those who take that release no longer trust it. The others still do, so say publicly that they should update

## Each time

1. Write the version into `src/dekko/__init__.py`, `CHANGELOG.md` with the date (`## 1.10.0 (2026-12-25)`) and `docs/TESTING.md`. The top part of the changelog is what people see before they say yes: write it for them.
   Is there something to see? Make a picture of it with `tools/media.mjs`, and say in `tools/releases.json` which line it belongs to. It is on the release's page then, and not in the changelog, which people read in a terminal.
   The page is made from the changelog and that file: *Improvements*, *Bugs fixed*, and at the end a button for each system. In `tools/releases.json` a line gets `"bug": true` if it was one. If somebody else did it or found it, add `"by": "their-name", "number": 17`: the page then thanks them with their name and the number of the pull request or issue.
2. Run all tests, commit, and build:

   ```sh
   python3 tools/release.py build
   ```

   This makes `dekko-X.Y.Z.zip`, `release.json` and its signature in `build/release` from the last commit, checks them with the code every Dekko uses, and prints the commands for what follows.
3. Let GitHub test the commit on Windows, Linux and in both browsers before anybody gets it: push it as a branch, open a pull request, and wait.
4. Tag it, publish the release with its three files, check what is there, and only then push `main`:

   ```sh
   git tag v1.10.0 COMMIT && git push origin v1.10.0      # the commit that was built, not whatever came after it
   gh release create v1.10.0 --verify-tag …
   python3 tools/release.py verify --published
   git push origin main
   ```

   In this order, because the install scripts are read from `main` and need a release with these files. Dekko 1.9 and older follow `main` itself, so they get the new version with the last step.
5. `gh workflow run "Follow the releases" -R Aryan-Techie/homebrew-tap`, or wait up to six hours.

## If something is wrong with a release

Publish a higher version that puts it right. Do not move a tag or replace a file: every Dekko that sees something else than what was signed refuses it, and says so. To stop a bad version from spreading in the meantime, mark it as a pre-release on GitHub. The newest release is then the one before, and nobody is offered it.
