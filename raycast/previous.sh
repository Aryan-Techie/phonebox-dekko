#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Previous Page
# @raycast.mode silent
# @raycast.icon ⬅️
# @raycast.packageName Dekko
# @raycast.description Turn the phone to the previous Dekko page

exec "$HOME/.local/share/dekko/bin/dekko-mac" page previous
