#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Next Page
# @raycast.mode silent
# @raycast.icon ➡️
# @raycast.packageName Dekko
# @raycast.description Turn the phone to the next Dekko page

exec "$HOME/.local/share/dekko/bin/dekko-mac" page next
