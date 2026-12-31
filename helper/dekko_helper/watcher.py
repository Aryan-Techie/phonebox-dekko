"""The part that keeps running. It tells the phone what changed: open apps and sites, sound outputs, the lock, music and
its cover, a microphone or camera in use, whether anybody is there, the desktop's colours and its wallpaper.

It costs little because it mostly waits, with the ears of the system it runs on. The song is asked from PhoneBox every
2 s, the lock and, in case nothing told of it, the theme are looked at along with it. With no phone connected, or with the
screens off, it asks for next to nothing.
"""
import json
import threading
import time

from . import checkouts, covers, meetings, notices, part
from .common import STATE, Agent, Config, is_ours, log
from .music import Music

apps, commands, ears, live, pictures, sound, system, theme = map(part, ("apps", "commands", "ears", "live", "pictures", "sound", "system", "theme"))

MUSIC_SITES = ("music.youtube.com", "open.spotify.com", "soundcloud.com", "music.apple.com", "music.amazon.", "jiosaavn.com", "gaana.com", "deezer.com",
               "tidal.com", "bandcamp.com")
MUSIC_TITLES = ("youtube music", "spotify", "soundcloud", "apple music", "amazon music", "jiosaavn", "gaana", "deezer", "tidal", "bandcamp")
VIDEO_PLAYERS = ("vlc", "mpv", "celluloid", "totem", "haruna", "smplayer", "kodi", "plex", "jellyfin", "stremio", "nuvio", "freetube", "clapper", "showtime", "mpc-hc", "mpc-be", "potplayer")
BROWSERS = (*apps.CHROMIUM, "edge", "firefox", "zen", "librewolf", "epiphany", "falkon", "plasma-browser-integration", "waterfox", "floorp")


def is_timed():
    """Whether the stopwatch counts right now (dekko_stopwatch.py). That one looks every ten seconds, so a time nobody looked
    at for a minute is from before. The Mac helper has the same function."""
    try:
        state = json.loads((STATE / "stopwatch.json").read_text(encoding="utf-8"))
        return bool(state["session"]["since"]) and time.time() - state["seen"] < 60
    except (OSError, ValueError, KeyError, TypeError):
        return False


class Watcher:
    def __init__(self):
        self.config = Config()
        self.agent = Agent(self.config["phonebox"])
        self.app_of = {}
        self.meetings = meetings.Meetings(self.config, self.agent) if self.config["meetings"]["enabled"] else None
        self.notices = notices.Notices(self.config["notifications"]) if self.config["notifications"]["enabled"] else None
        self.sent, self.jobs = {}, {}      # push key -> the value the phone has; name of a job -> when it is due
        self.phone_online = False
        self.windows, self.last_tap, self.ticks = [], time.monotonic(), 0
        self.song, self.song_is_music, self.cover_for, self.cover = "", False, "", None
        self.music = Music()
        self.theme_stamp, self.recording = "", None
        self.wallpaper_stamp, self.wallpaper_gone, self.wallpaper = "", None, None
        self.live, self.playing = {}, False
        self.checkouts, self.reads_checkouts = None, False
        standby = self.config["standby"]
        self.waits = {key: minutes * 60 for key, minutes in (("away", standby["whenAway"]), ("dark", standby["darkAfter"])) if minutes}
        self.ears = ears.Ears(self)

    def find_apps(self):
        self.app_of = {item["id"]: apps.find(item["app"]) for item in self.config.items if item.get("app")}

    # ---- sending

    def send(self, key, value):
        """Pushes a value only when it differs from what the phone has."""
        if key in self.sent and self.sent[key] == value:
            return
        if self.agent.push(key, value):
            self.sent[key] = value

    def send_all(self):
        """Now and then everything goes out again, in case PhoneBox lost something."""
        self.sent, self.theme_stamp, self.wallpaper_stamp = {}, "", ""
        self.send_lock()
        self.send_outputs()
        self.send_windows()
        self.send_theme()
        self.check_song()
        self.send_live()
        self.send_away()
        self.send_quiet()
        self.send_meetings()
        self.read_checkouts()

    def send_outputs(self):
        try:
            self.send("outputs", sound.outputs(self.config["controls"]["hideOutputs"]))
        except OSError:      # one went away in this very moment, which is about to be news of its own
            self.soon("outputs", 1)

    def send_windows(self):
        try:
            self.windows = self.ears.desktop.windows() if self.ears.desktop else []
        except (OSError, ValueError):
            self.windows = []
            return self.ears.lose_desktop()
        kinds = {window.kind for window in self.windows}
        self.send("running", [item["id"] for item in self.config.items
                              if (commands.is_running(item["id"]) if item.get("run") else any(self.owns(item, kind) for kind in kinds))])

    def owns(self, item, kind):
        if item.get("url"):
            return apps.site_owns(item, kind)
        app = self.app_of.get(item["id"])
        return bool(app) and app.owns(kind)

    def send_lock(self):
        if self.config["standby"]["onLock"]:
            try:
                self.send("locked", system.is_locked(self.ears.desktop))
            except OSError:
                self.ears.lose_desktop()

    def send_theme(self):
        if self.config["theme"] != "desktop":
            return
        self.send_wallpaper()
        stamp = theme.stamp()
        if stamp == self.theme_stamp:
            return
        colours = theme.read()
        if stamp and not colours:      # caught while the desktop was writing it
            return
        self.theme_stamp = stamp
        self.send("theme", colours or False)      # False: Dekko's own

    def send_wallpaper(self):
        if self.config["wallpaper"] is not True:      # "phonebox": the picture is there already
            return
        path, stamp = theme.wallpaper()
        if stamp == self.wallpaper_stamp:
            self.wallpaper_gone = None
            return
        if not stamp and self.wallpaper_stamp:      # while a desktop puts a theme in place there is none for a moment
            self.wallpaper_gone = self.wallpaper_gone or time.monotonic()
            if time.monotonic() - self.wallpaper_gone < 1:
                return self.soon("theme", 1)
        self.wallpaper_stamp, self.wallpaper_gone = stamp, None
        if not path:
            self.wallpaper = None
            return self.send("wallpaper", False)

        def load():      # a large picture takes a moment
            try:
                small = pictures.wallpaper(path)
            except OSError:      # it went away in this very moment
                small = None
            if self.wallpaper_stamp == stamp:      # else it is another one by now
                self.wallpaper = small
                ears.tell_watcher(b"wallpaper")
        threading.Thread(target=load, daemon=True).start()

    def send_quiet(self):
        if self.config["controls"]["focusShortcut"]:
            now = system.quiet()
            if now is not None:
                self.send("dnd", {"on": now})

    def send_meetings(self):
        found = self.meetings and self.meetings.read()
        if found:
            self.send("meetings", found[0])
            if found[1]:
                self.agent.push("notify", found[1])

    def pass_on(self, *notice):
        """A notification of an app, for the phone. Nobody reads one on a phone beside a locked computer, and with Do Not Disturb
        on the computer shows none either."""
        try:
            if not self.phone_online or system.is_locked(self.ears.desktop) or system.quiet():
                return
        except OSError:
            return
        note = self.notices.note(*notice)
        if note and self.agent.push("notify", note):
            self.agent.request("push/dekko-notify", "DELETE")      # the phone has it by now. PhoneBox would keep it, in a file as well

    def read_checkouts(self):
        """PhoneBox tells the pages everything about an AI session but which branch it works on. A disk far away may take its
        time, so everything else goes on."""
        agents = self.config["agents"]
        if self.reads_checkouts or not agents["enabled"] or agents["show"] == "limits" or agents["branch"] == "never":
            return
        self.reads_checkouts = True

        def load():
            try:
                found = checkouts.every(self.agent)
                self.checkouts = self.checkouts if found is None else found      # the next round sends it
            finally:
                self.reads_checkouts = False
        threading.Thread(target=load, daemon=True).start()

    def send_live(self, listeners=True):
        """Where the sound server says when an app starts to record, only the camera is looked at in between."""
        if not self.config["live"]["show"]:
            return
        if listeners or not self.live:
            try:
                self.live = live.microphone(self.config["live"]["ignore"])
            except OSError:      # a microphone went away in this very moment
                return self.soon("live", 1)
            self.give_sound_back()
        self.live = {**self.live, "camera": live.camera_runs()}
        self.send("live", self.live)

    def give_sound_back(self):
        """The next call never starts muted."""
        if live.muted() and not self.live.get("microphone"):
            live.unmute()

    def send_away(self):
        """First Standby, then a dark screen. Never while something plays, in a call or with the stopwatch on: then somebody
        sits there and only listens, or works on paper and wants to see the time."""
        there = self.playing or self.live.get("microphone") or self.live.get("camera") or time.monotonic() - self.last_tap < 60 or is_timed()
        for key, quiet in self.ears.quiet().items():
            self.send(key, quiet and not there)

    def send_recording(self):
        """Notices a recorder that was ended by something other than a tap."""
        now = bool(system.recording())
        if self.recording and not now:
            self.agent.push("recording", {"on": False, "saved": True})
        self.recording = now

    # ---- song

    def is_music(self, app, title):
        """The Music page opens for music, not for any video. In a browser the window that shows the song decides."""
        name = app.lower()
        if name in map(str.lower, self.config["music"]["always"]):
            return True
        if any(player in name for player in VIDEO_PLAYERS) or name in map(str.lower, self.config["music"]["ignore"]):
            return False
        if not any(browser in name for browser in BROWSERS):
            return True
        for window in self.windows:
            text, kind = window.title.lower(), window.kind.lower()
            if any(site.replace("/", "_") in kind for site in MUSIC_SITES):
                return True
            if title[:40].lower() in text and any(name in text[len(title[:40]):] for name in MUSIC_TITLES):
                return True
        return False

    def check_song(self):
        media = (self.agent.json("state") or {}).get("media") or {}
        title, artist, app = (media.get(key) or "" for key in ("title", "artist", "app"))
        song = "|".join((app, title, artist))
        if song != self.song:
            self.song, self.song_is_music = song, bool(title) and self.is_music(app, title)
        self.playing = media.get("playing") is True
        for key, value in self.music.look(self.song_is_music, self.playing, time.time(), self.island_tapped).items():
            self.send(key, value)
        self.send_cover(title, artist, media.get("artId"), media.get("durMs") or 0)

    def island_tapped(self):
        """When a tap on the island was the last one to play or pause (main.py), in seconds."""
        at = (self.agent.json("push/dekko-here") or {}).get("data")
        return at / 1000 if isinstance(at, int) else 0

    def send_cover(self, title, artist, art, length):
        wanted = f"{title}|{artist}|{art}"
        if wanted == self.cover_for:
            if self.cover and self.sent.get("cover") != self.cover:
                self.send("cover", self.cover)
            return
        self.cover_for, self.cover = wanted, None
        country = self.config["music"]["coverSearch"] if self.song_is_music else None

        def load():      # may take seconds, so everything else goes on
            found = covers.search(title, artist, length, country) if country else None
            data = self.agent.request(f"art?id={art}") if not found and art else None
            found = found or (pictures.cover(data) if data else None) or "none"
            if wanted == self.cover_for:
                self.cover = found
                ears.tell_watcher(b"cover")
        threading.Thread(target=load, daemon=True).start()

    # ---- the phone, and whether anybody is there

    def look_for_phone(self):
        """A phone with PhoneBox's app, or a browser that was paired with it: an iPhone, an iPad. PhoneBox keeps the two apart."""
        def any_is_here(devices):
            return any(time.time() * 1000 - (device.get("lastSeen") or 0) < 20_000 for device in devices or [])
        online = any_is_here(self.agent.json("phones")) or any_is_here((self.agent.json("browsers") or {}).get("browsers"))
        is_back = online and not self.phone_online and is_ours(self.agent.json("info"))
        self.phone_online = online and (self.phone_online or is_back)
        if is_back:
            self.send_all()
            self.soon("round", 2)

    def is_idle(self):
        try:
            return time.monotonic() - self.last_tap > 120 and bool(self.ears.is_dark() or self.sent.get("away") or self.sent.get("dark"))
        except (OSError, ValueError):
            return False

    # ---- waiting

    def hear(self, what):
        """A tap, or b"cover" or b"wallpaper" from the thread that loads them."""
        if what in (b"cover", b"wallpaper"):
            return self.soon(what.decode(), 0)
        self.last_tap = time.monotonic()
        self.soon("windows", .3)
        self.soon("windows again", 1.5)      # an app takes a moment to open or close
        self.soon("quiet", .3)
        self.soon("live", 0)

    def soon(self, name, seconds):
        self.jobs[name] = min(self.jobs.get(name, 1e12), time.monotonic() + seconds)

    def do(self, name):
        if name == "phone":
            self.soon(name, 10)
            self.look_for_phone()
            self.ears.look()
        elif name == "everything":
            self.soon(name, 60)
            self.ears.listen_to_sound()
            if self.phone_online and not self.is_idle():
                self.send_all()
            elif live.muted():      # the phone went away during the call
                self.live = {}
                self.send_live()
        elif name == "round":
            self.soon(name, 2 if self.phone_online else 60)      # look_for_phone calls it back
            self.ticks += 1
            if self.phone_online and (self.ticks % 5 == 0 or not self.is_idle()):
                self.send_lock()
                self.send_theme()
                self.ears.look_closely()
                self.check_song()
                self.send_live(listeners=False)
                self.send_away()
                self.send_recording()
                if self.ticks % 3 == 0:      # somebody may switch it at the computer, and no desktop says so
                    self.send_quiet()
                if self.checkouts is not None:
                    self.send("checkouts", self.checkouts)
                if self.ticks % 3 == 0 or self.ticks % 5 == 0:      # the fifth is the only one that comes here while nobody is there
                    self.read_checkouts()
                if self.meetings and self.ticks % 10 == 0:
                    self.send_meetings()
        elif not self.phone_online:
            return
        elif name in ("windows", "windows again"):
            self.send_windows()
        elif name == "outputs":
            self.send_outputs()
        elif name == "cover":
            self.send("cover", self.cover)
        elif name == "theme":
            self.send_theme()
        elif name == "wallpaper":
            self.send("wallpaper", self.wallpaper or False)      # False: none
        elif name == "live":
            self.send_live()
            self.send_away()
        elif name == "away":
            self.send_away()
        elif name == "quiet":
            self.send_quiet()

    def run(self):
        missing = self.ears.open()
        log(f"watching {len(self.config.items)} shortcuts" + (f". {missing}" if missing else ""))
        self.soon("phone", 0)
        self.soon("round", 2)
        self.soon("everything", 60)
        while True:
            self.ears.wait(max(0, min(self.jobs.values()) - time.monotonic()))
            for name in [name for name, due in self.jobs.items() if due <= time.monotonic()]:
                del self.jobs[name]
                self.do(name)
