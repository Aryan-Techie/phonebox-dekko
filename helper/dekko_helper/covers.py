"""The real cover of a song, where a browser or an app only gives a small or cut one."""
import json
import re
import unicodedata
import urllib.parse

from .common import fetch, whole


def _plain(text):
    text = re.sub(r"\s*[\(\[][^\)\]]*(official|video|audio|lyric|visuali[sz]er|remaster|live|hd|4k|from)[^\)\]]*[\)\]]", "", text, flags=re.I)
    return "".join(letter for letter in unicodedata.normalize("NFKD", text).casefold() if letter.isalnum())


def search(title, artist, length, country):
    """The address of a cover from Apple's song search. Off unless music.coverSearch names a country."""
    wanted, by = _plain(title), _plain(re.split("[,&]", artist)[0])
    if not wanted or not by:
        return None
    words = urllib.parse.urlencode({"term": f"{title} {artist}", "entity": "song", "limit": 15, "country": country})
    try:
        with fetch("https://itunes.apple.com/search?" + words, timeout=10) as answer:
            songs = json.loads(whole(answer, 10))["results"]
    except (OSError, ValueError, KeyError):
        return None
    best, points = None, 2      # the title has to fit, and then the artist or the length: a title alone finds covers of covers
    for song in songs:
        name, singer = _plain(song.get("trackName") or ""), _plain(song.get("artistName") or "")
        if not song.get("artworkUrl100") or not name or not (name.startswith(wanted) or wanted.startswith(name)):
            continue
        now = (2 if name == wanted else 1) + (3 if singer and (by in singer or singer in by) else 0) \
            + (2 if length and abs((song.get("trackTimeMillis") or -1e9) - length) < 4000 else 0)
        if now > points:
            best, points = song["artworkUrl100"], now
    return best and best.replace("100x100bb", "600x600bb")
