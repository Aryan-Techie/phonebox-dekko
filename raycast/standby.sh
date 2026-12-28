#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Standby
# @raycast.mode silent
# @raycast.icon 🕙
# @raycast.packageName Dekko
# @raycast.description Show Standby over the page the phone is on; again closes it

exec "$HOME/.local/share/dekko/bin/dekko-mac" page standby
