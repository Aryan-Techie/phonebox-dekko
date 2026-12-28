#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Stopwatch
# @raycast.mode silent
# @raycast.icon ⏱️
# @raycast.packageName Dekko
# @raycast.description Show the stopwatch on the phone; again goes back

exec "$HOME/.local/share/dekko/bin/dekko-mac" page stopwatch
