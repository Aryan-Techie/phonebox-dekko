#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Phone: Tasks
# @raycast.mode silent
# @raycast.icon ✅
# @raycast.packageName Dekko
# @raycast.description Show Tasks on the phone

exec "$HOME/.local/share/dekko/bin/dekko-mac" page tasks
