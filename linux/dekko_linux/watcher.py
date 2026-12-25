"""The part that keeps running. It tells the phone what changed: open apps and sites, sound outputs, the lock, music and
its cover, a microphone or camera in use, whether anybody is there, the desktop's colours.

It costs little because it mostly waits: the window manager and the sound server say when something changes. The song is
asked from PhoneBox every 2 s, the lock and the theme are looked at along with it. With no phone connected, or with the
screens off, it asks for next to nothing.
"""
import os
import selectors
import socket
import subprocess
import threading
import time

from . import apps, commands, desktop, live, meetings, pictures, sound, system, theme
from .common import RUNTIME, Agent, Config, join_session, log
from .idle import Idle

TAPS = RUNTIME / "dekko-taps.sock"      # every `dekko-linux` a tap on the phone starts says so here, and the dots follow at once
MUSIC_SITES = ("music.youtube.com", "open.spotify.com", "soundcloud.com", "music.apple.com", "music.amazon.", "jiosaavn.com", "gaana.com", "deezer.com",
               "tidal.com", "bandcamp.com")
MUSIC_TITLES = ("youtube music", "spotify", "soundcloud", "apple music", "amazon music", "jiosaavn", "gaana", "deezer", "tidal", "bandcamp")
VIDEO_PLAYERS = ("vlc", "mpv", "celluloid", "totem", "haruna", "smplayer", "kodi", "plex", "jellyfin", "stremio", "freetube", "clapper", "showtime")
BROWSERS = (*apps.CHROMIUM, "firefox", "zen", "librewolf", "epiphany", "falkon", "plasma-browser-integration", "waterfox", "floorp")


def tell_watcher(what=b"tap"):
    """Called by a command that may have changed something the watcher shows."""
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as link:
        try:
            link.sendto(what, str(TAPS))
        except OSError:
            pass      # nobody is watching


class Watcher:
    def __init__(self):
        self.config = Config()
        self.agent = Agent(self.config["phonebox"])
        self.app_of = {}
        self.meetings = meetings.Meetings(self.config, self.agent) if self.config["meetings"]["enabled"] else None
        self.sent, self.jobs = {}, {}      # push key -> the value the phone has; name of a job -> when it is due
        self.phone_online, self.sound = False, None
        self.desktop, self.windows, self.last_tap, self.ticks = None, [], time.monotonic(), 0
        self.song, self.song_is_music, self.cover_for, self.cover = "", False, "", None
        self.theme_stamp, self.recording = "", None
        self.live, self.playing, self.idle = {}, False, None
        standby = self.config["standby"]
        self.waits = {key: minutes * 60 for key, minutes in (("away", standby["whenAway"]), ("dark", standby["darkAfter"])) if minutes}
        self.selector = selectors.DefaultSelector()

    # ---- sending

    def send(self, key, value):
        """Pushes a value only when it differs from what the phone has."""
        if key in self.sent and self.sent[key] == value:
            return
        if self.agent.push(key, value):
            self.sent[key] = value

    def send_all(self):
        """Now and then everything goes out again, in case PhoneBox lost something."""
        self.sent, self.theme_stamp = {}, ""
        self.send_lock()
        self.send("outputs", sound.outputs(self.config["controls"]["hideOutputs"]))
        self.send_windows()
        self.send_theme()
        self.check_song()
        self.send_live()
        self.send_away()
        self.send_quiet()
        self.send_meetings()

    def send_windows(self):
        try:
            self.windows = self.desktop.windows() if self.desktop else []
        except (OSError, ValueError):
            return self.lose_desktop()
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
                self.send("locked", system.is_locked(self.desktop))
            except OSError:
                self.lose_desktop()

    def send_theme(self):
        if self.config["theme"] != "desktop":
            return
        stamp = theme.stamp()
        if stamp == self.theme_stamp:
            return
        colours = theme.read()
        if stamp and not colours:      # caught while the desktop was writing it
            return
        self.theme_stamp = stamp
        self.send("theme", colours or False)      # False: Dekko's own

    def send_quiet(self):
        if self.config["controls"]["focusShortcut"]:
            now = system.quiet()
            if now:
                self.send("dnd", {"on": now[0]})

    def send_meetings(self):
        found = self.meetings and self.meetings.read()
        if found:
            self.send("meetings", found[0])
            if found[1]:
                self.agent.push("notify", found[1])

    def send_live(self, listeners=True):
        """The sound server says when an app starts to record, so in between only the camera is looked at."""
        if not self.config["live"]["show"]:
            return
        if listeners or not self.live:
            self.live = live.microphone(self.config["live"]["ignore"])
            if not self.live["microphone"] and live.muted():
                live.unmute()
        self.live = {**self.live, "camera": live.camera_runs()}
        self.send("live", self.live)

    def send_away(self):
        """First Standby, then a dark screen. Never while something plays or in a call: then somebody sits there and only
        listens."""
        there = self.playing or self.live.get("microphone") or self.live.get("camera") or time.monotonic() - self.last_tap < 60
        if self.idle:
            for key, quiet in self.idle.now.items():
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
        if any(player in name for player in VIDEO_PLAYERS):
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
        self.send("music", self.song_is_music and self.playing)
        self.send_cover(title, artist, media.get("artId"), media.get("durMs") or 0)

    def send_cover(self, title, artist, art, length):
        wanted = f"{title}|{artist}|{art}"
        if wanted == self.cover_for:
            if self.cover and self.sent.get("cover") != self.cover:
                self.send("cover", self.cover)
            return
        self.cover_for, self.cover = wanted, None
        country = self.config["music"]["coverSearch"] if self.song_is_music else None

        def load():      # may take seconds, so everything else goes on
            found = pictures.search_cover(title, artist, length, country) if country else None
            data = self.agent.request(f"art?id={art}") if not found and art else None
            found = found or (pictures.cover(data) if data else None) or "none"
            if wanted == self.cover_for:
                self.cover = found
                tell_watcher(b"cover")
        threading.Thread(target=load, daemon=True).start()

    # ---- the phone, and whether anybody is there

    def look_for_phone(self):
        """A phone with PhoneBox's app, or a browser that was paired with it: an iPhone, an iPad. PhoneBox keeps the two apart."""
        def any_is_here(devices):
            return any(time.time() * 1000 - (device.get("lastSeen") or 0) < 20_000 for device in devices or [])
        online = any_is_here(self.agent.json("phones")) or any_is_here((self.agent.json("browsers") or {}).get("browsers"))
        is_back, self.phone_online = online and not self.phone_online, online
        if is_back:
            self.send_all()

    def is_idle(self):
        try:
            return time.monotonic() - self.last_tap > 120 and bool(self.desktop and self.desktop.is_dark())
        except (OSError, ValueError):
            return False

    # ---- waiting

    def find_desktop(self):
        """At login this may run before the desktop does, and a desktop can end and start again."""
        if self.desktop:
            return
        join_session()      # it also says where apps are
        self.app_of = {item["id"]: apps.find(item["app"]) for item in self.config.items if item.get("app")}
        self.desktop = desktop.find()
        if self.desktop:
            try:
                link = self.desktop.listen()
            except OSError:
                self.desktop = None
                return
            self.selector.register(link, selectors.EVENT_READ, self.on_windows)
            log(f"connected to {type(self.desktop).__name__}")
            if self.phone_online:
                self.send_windows()

    def find_idle(self):
        if self.idle or not self.waits or not self.desktop:
            return
        try:
            self.idle = Idle(self.waits)
        except OSError:
            return      # not Wayland
        self.selector.register(self.idle, selectors.EVENT_READ, self.on_idle)

    def on_idle(self, idle):
        try:
            if idle.read():
                self.soon("away", 0)
        except OSError:
            self.selector.unregister(idle)
            idle.close()
            self.idle = None

    def lose_desktop(self):
        for key in list(self.selector.get_map().values()):
            if key.data == self.on_windows:
                self.selector.unregister(key.fileobj)
                key.fileobj.close()
        self.desktop, self.windows = None, []

    def on_windows(self, link):
        try:
            data = link.recv(65536)
        except OSError:
            data = b""
        if not data:
            self.lose_desktop()
        elif self.desktop.is_change(data):
            self.soon("windows", .15)

    def on_sound(self, pipe):
        data = os.read(pipe.fileno(), 65536)
        if not data:      # the sound server went away; the round every minute looks again
            self.selector.unregister(pipe)
            self.sound = None
            return
        if b"on sink #" in data or b"on server" in data:
            self.soon("outputs", .4)      # one change is announced several times
        if b"on source" in data:      # a microphone, or an app that records with one
            self.soon("live", .2)

    def on_tap(self, link):
        if link.recv(64) == b"cover":      # from the thread that loads them
            return self.soon("cover", 0)
        self.last_tap = time.monotonic()
        self.soon("windows", .3)
        self.soon("windows again", 1.5)      # an app takes a moment to open or close
        self.soon("quiet", .3)
        self.soon("live", 0)

    def listen_to_sound(self):
        if self.sound and self.sound.poll() is None:
            return
        try:
            self.sound = subprocess.Popen(["pactl", "subscribe"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env={**os.environ, "LC_ALL": "C.UTF-8"})
            self.selector.register(self.sound.stdout, selectors.EVENT_READ, self.on_sound)
        except OSError:
            self.sound = None

    def soon(self, name, seconds):
        self.jobs[name] = min(self.jobs.get(name, 1e12), time.monotonic() + seconds)

    def do(self, name):
        if name == "phone":
            self.soon(name, 10)
            self.look_for_phone()
            self.find_desktop()
            self.find_idle()
        elif name == "everything":
            self.soon(name, 60)
            self.listen_to_sound()
            if self.phone_online and not self.is_idle():
                self.send_all()
        elif name == "round":
            self.soon(name, 2)
            self.ticks += 1
            if self.phone_online and (self.ticks % 5 == 0 or not self.is_idle()):
                self.send_lock()
                self.send_theme()
                self.check_song()
                self.send_live(listeners=False)
                self.send_away()
                self.send_recording()
                if self.meetings and self.ticks % 10 == 0:
                    self.send_meetings()
        elif not self.phone_online:
            return
        elif name in ("windows", "windows again"):
            self.send_windows()
        elif name == "outputs":
            self.send("outputs", sound.outputs(self.config["controls"]["hideOutputs"]))
        elif name == "cover":
            self.send("cover", self.cover)
        elif name == "live":
            self.send_live()
            self.send_away()
        elif name == "away":
            self.send_away()
        elif name == "quiet":
            self.send_quiet()

    def run(self):
        TAPS.unlink(missing_ok=True)
        taps = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        taps.bind(str(TAPS))
        self.selector.register(taps, selectors.EVENT_READ, self.on_tap)
        self.find_desktop()
        self.find_idle()
        self.listen_to_sound()
        log(f"watching {len(self.config.items)} shortcuts" + ("" if self.desktop else ". No window manager Dekko can talk to yet: Hyprland, Sway, i3 or niri"))
        self.soon("phone", 0)
        self.soon("round", 2)
        self.soon("everything", 60)
        while True:
            wait = max(0, min(self.jobs.values()) - time.monotonic())
            for key, _ in self.selector.select(wait):
                key.data(key.fileobj)
            for name in [name for name, due in self.jobs.items() if due <= time.monotonic()]:
                del self.jobs[name]
                self.do(name)
