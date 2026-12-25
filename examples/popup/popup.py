#!/usr/bin/env python3
"""Shows a popup on the phone, from any script on this computer:

  python3 popup.py "Backup finished" "212 GB in 14 min" --badge done --detail Drive Attic

It talks to PhoneBox on this computer and to nobody else. docs/schemas/popup.schema.json says what else a popup can have.
"""
import argparse
import json
import time
import urllib.request

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("title")
parser.add_argument("text", nargs="?", default="")
parser.add_argument("--badge", choices=("done", "video", "alert"))
parser.add_argument("--detail", nargs=2, action="append", default=[], metavar=("NAME", "VALUE"), help="a row that a tap on the popup shows")
parser.add_argument("--port", type=int, default=8765, help="PhoneBox's, if you changed it")
options = parser.parse_args()

popup = {"id": time.time_ns() // 1_000_000, "title": options.title, "text": options.text, "details": options.detail}
if options.badge:
    popup["badge"] = options.badge
request = urllib.request.Request(f"http://127.0.0.1:{options.port}/api/push/dekko-notify", json.dumps(popup).encode(), {"Content-Type": "application/json"})
urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=5).close()      # never through a proxy: it is this computer
