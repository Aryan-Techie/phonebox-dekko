#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Mac Controls
# @raycast.mode silent
# @raycast.icon 🎛️
# @raycast.packageName Dekko
# @raycast.description Show Controls over the page the phone is on; again closes them

exec "$HOME/.local/share/dekko/bin/dekko-mac" page controls
