# The words on the phone, in other languages

One file for each language, named by its tag: `pt-BR.json`. On the left is our English text as it stands in the pages, on the right how you say it.

To add a language, copy `pt-BR.json`, name it after yours and translate the right side.

- `{}` is a number, a time or a name. Keep as many as there are, in the same order.
- What follows a `|` only tells two meanings apart: `Clear` is the sky, `Clear|date` takes the date off a task. It is never shown.
- Keep it short. Most of these stand on a button or under a ring, on a screen as wide as your hand.

Then set `"locale"` to your tag in `dekko settings`, under *Language and dates*, and look at every page. `PYTHONPATH=tests/python:tests/fakes python3 -m unittest test_pages` says when a text is missing.

Three things stay as they are: the settings page on the computer, the names of your tiles, which are whatever you type, and the quotes on Standby, which you can [replace with your own](../../docs/CONFIGURATION.md).
