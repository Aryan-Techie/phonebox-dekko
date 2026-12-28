#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Stopwatch: Start, Pause or Go On
# @raycast.mode silent
# @raycast.icon ⏯️
# @raycast.packageName Dekko
# @raycast.description Start the stopwatch, pause it, or let it go on

exec /usr/bin/python3 "$HOME/.local/share/dekko/lib/dekko_stopwatch.py" toggle
