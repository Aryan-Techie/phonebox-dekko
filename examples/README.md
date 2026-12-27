# Examples

Everything here works as it is, and the test suite tries it with every change. Names and addresses are made up.

| | |
|---|---|
| [`decks/first.json`](decks/first.json) | The smallest deck that is of use |
| [`decks/developer.json`](decks/developer.json) | Commands as switches, a local server, the tablet's other half |
| [`decks/ableton.json`](decks/ableton.json) | Tiles that press keys: play, record, undo, quantize in Ableton Live |
| [`decks/quiet.json`](decks/quiet.json) | Asks nobody on the internet for anything |
| [`decks/own-colours.json`](decks/own-colours.json) | Colours and quotes of your own |
| [`popup/popup.py`](popup/popup.py) | A popup on the phone from any script |

Look at one without changing anything:

```sh
./dekko check examples/decks/developer.json
./dekko demo --config examples/decks/developer.json
```

To use one, copy the parts you like into your own `config.json`. [docs/EXTENDING.md](../docs/EXTENDING.md) has the safe way to do that, and says where a new button, setting or page of Dekko itself goes.
