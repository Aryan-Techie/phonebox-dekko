"""Tells search engines which pages the website has: python3 tools/indexnow.py build/site

IndexNow (https://www.indexnow.org) is read by Bing, DuckDuckGo, Yandex and others. The key only proves that whoever
sends the list can also put a file on the website; it is public.
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

KEY = "b4794c89a21866d6579e82d075e15613"


def main(site):
    pages = re.findall(r"<loc>(.+?)</loc>", (Path(site) / "sitemap.xml").read_text(encoding="utf-8"))
    host = pages[0].split("/")[2]
    body = {"host": host, "key": KEY, "keyLocation": f"https://{host}/{KEY}.txt", "urlList": pages}
    request = urllib.request.Request("https://api.indexnow.org/indexnow", json.dumps(body).encode(), {"Content-Type": "application/json; charset=utf-8", "User-Agent": "website-build"})
    with urllib.request.urlopen(request, timeout=30) as answer:
        print(f"{len(pages)} pages, {answer.status}")


if __name__ == "__main__":
    main(sys.argv[1])
