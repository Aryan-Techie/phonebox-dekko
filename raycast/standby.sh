#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Standby
# @raycast.mode silent
# @raycast.icon 🕙
# @raycast.packageName Dekko
# @raycast.description Show Standby on the phone; again goes back to Shortcuts

exec "$HOME/.local/share/dekko/bin/dekko-mac" page standby
