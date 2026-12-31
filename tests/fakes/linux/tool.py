#!/usr/bin/env python3
"""One stand-in for many programs, by the name it is linked under: writes down how it was called and answers like the
real one. DEKKO_TEST_STATE is a JSON file with the sinks and whether notifications are silent."""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

name, words = Path(sys.argv[0]).name, sys.argv[1:]
with open(os.environ["DEKKO_TEST_LOG"], "a", encoding="utf-8") as log:
    log.write(" ".join([name, *words]) + "\n")
place = Path(os.environ["DEKKO_TEST_STATE"])
state = json.loads(place.read_text())

if name == "systemd-run":
    sys.exit(subprocess.run(words[words.index("--") + 1:], check=False).returncode)
if name == "pactl" and words == ["subscribe"]:
    time.sleep(60)
answers = {
    "pactl get-default-sink": state["sink"],
    "pactl -f json list sinks": json.dumps(state["sinks"]),
    "pactl -f json list sources": json.dumps(state.get("sources", [])),
    "pactl -f json list source-outputs": json.dumps(state.get("recorders", [])),
    "pactl list short sink-inputs": "7\t1\t42\tPipeWire\tfloat32le\n8\t1\t-\tPipeWire\tfloat32le",
    "makoctl mode": "default\ndo-not-disturb" if state["quiet"] else "default",
    "loginctl show-user": "2",
    "xdg-settings get default-web-browser": "chromium.desktop",
    "xdg-terminal-exec --print-id": "foot.desktop",
    "loginctl show-session": "yes" if state["locked"] else "no",
}
line = " ".join([name, *words])
settings = state.get("settings", {})
if name == "makoctl" and not state.get("mako", True):
    sys.exit("another program shows the notifications")
if name == "gsettings":
    setting = " ".join(words[1:3])
    if setting not in settings:
        sys.exit("No such key")
    if words[0] == "get":
        print(settings[setting])
    else:
        settings[setting] = words[3]
        place.write_text(json.dumps(state))
    sys.exit()
if name == "xfconf-query":
    if words == ["-c", "xfce4-notifyd", "-lv"]:
        print("/log-max-size-enabled  true", *(f"{setting}  {value}" for setting, value in settings.items()), sep="\n")
    elif words[:-1] == ["-c", "xfce4-notifyd", "-p", "/do-not-disturb", "-n", "-t", "bool", "-s"]:
        place.write_text(json.dumps({**state, "settings": {**settings, words[3]: words[-1]}}))
    else:
        sys.exit(f"Property \"{words[3]}\" does not exist on channel \"{words[1]}\".")
    sys.exit()
if line == "makoctl mode -t do-not-disturb":
    state["quiet"] = not state["quiet"]
    place.write_text(json.dumps(state))
elif line.startswith("pactl set-source-mute"):
    for source in state["sources"]:
        if source["name"] == words[1]:
            source["mute"] = words[2] == "1"
    place.write_text(json.dumps(state))
elif line.startswith("pactl set-default-sink"):
    state["sink"] = words[1]
    place.write_text(json.dumps(state))
else:
    print(next((answer for start, answer in answers.items() if line.startswith(start)), ""))
