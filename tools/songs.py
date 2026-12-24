"""Makes the three songs of the website, which its invented phone plays: site/songs/*.mp3. Every sound is computed here,
nothing is sampled. Needs numpy, scipy and ffmpeg:

uv run --with numpy --with scipy python tools/songs.py [tide] [planets] [bus]"""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

R = 44100
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def filt(x, f, k="low", o=2): return sosfilt(butter(o, f, k, fs=R, output="sos"), x, axis=0)
def ts(d): return np.arange(int(d * R)) / R
def rel(x, ms=30):
    n = min(len(x), int(ms * R / 1000)); x[-n:] *= np.linspace(1, 0, n); return x


class Song:
    def __init__(self, bpm, bars, seed):
        self.beat = 60 / bpm; self.bar = 4 * self.beat; self.bars = bars
        self.n = int(round(bars * self.bar * R)); self.rng = np.random.default_rng(seed); self.bus = {}

    def put(self, name, beat, x, g=1., pan=0.):      # wraps round the end, so that the loop has no seam
        bus = self.bus.setdefault(name, np.zeros((self.n, 2))); i = int(round(beat * self.beat * R))
        at = (i + np.arange(len(x))) % self.n
        np.add.at(bus[:, 0], at, x * g * np.cos((pan + 1) * np.pi / 4) * 1.414)
        np.add.at(bus[:, 1], at, x * g * np.sin((pan + 1) * np.pi / 4) * 1.414)

    def around(self, x, work):      # filters and echoes see the loop before, so they arrive already ringing
        return work(np.concatenate([x, x, x]))[self.n:2 * self.n]

    def echo(self, x, beats, feed=.4, damp=3200):
        out = np.zeros_like(x); y = x
        for i in range(1, 7):
            y = self.around(np.roll(y, int(beats * self.beat * R), axis=0) * feed, lambda z: filt(z, damp))
            out += y[:, ::-1] if i % 2 else y
        return out

    def room(self, x, seconds=1.9, decay=3.6, bright=4800):
        n = int(seconds * R); t = np.arange(n) / R
        ir = filt(filt(self.rng.standard_normal((n, 2)), bright), 250, "high") * np.exp(-t * decay)[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
        return self.around(x, lambda z: np.stack([fftconvolve(z[:, c], ir[:, c])[:len(z)] for c in (0, 1)], 1))

    def duck(self, beats, depth=.7, length=.26):
        d = np.ones(self.n); n = int(length * R)
        for b in beats:
            at = (int(b * self.beat * R) + np.arange(n)) % self.n; d[at] = np.minimum(d[at], np.linspace(depth, 1, n))
        return d[:, None]

    # instruments
    def ep(self, m, d, v=1.):
        t = ts(d); f = hz(m); mod = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.2) * 1.5 * v + .35 * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t * 16) * v
        x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 1.15) + .25 * np.sin(2 * np.pi * f * 1.003 * t) * np.exp(-t * .9)
        return rel(x * np.minimum(t / .006, 1), 90)

    def pad(self, m, d, soft=.7):
        t = ts(d); x = sum(np.sin(2 * np.pi * hz(m) * (1 + c) * t + p) + .22 * np.sin(4 * np.pi * hz(m) * (1 + c) * t + p) for c, p in ((-.0022, 0), (0., 1.3), (.0024, 2.6)))
        return x * np.minimum(t / soft, 1) * np.minimum((d - t) / soft, 1) / 3

    def saws(self, m, d, soft=.35, wide=.006, voices=5):
        t = ts(d); x = np.zeros((len(t), 2)); f = hz(m)
        for i in range(voices):
            c = (i / (voices - 1) - .5) * 2; ph = (f * (1 + c * wide) * t + self.rng.random()) % 1; s = 2 * ph - 1
            x[:, 0] += s * (1 - .5 * c); x[:, 1] += s * (1 + .5 * c)
        return x * (np.minimum(t / soft, 1) * np.minimum((d - t) / soft, 1))[:, None] / voices

    def bell(self, m, d=1.6, k=3.2):
        t = ts(d); f = hz(m); return rel((np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 9)) * np.exp(-t * k) * np.minimum(t / .003, 1))

    def wood(self, m, d=.9):      # marimba: a sine, its fourth harmonic, a knock
        t = ts(d); f = hz(m); return rel((np.sin(2 * np.pi * f * t) * np.exp(-t * 6.5) + .35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 22) + .08 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 60)) * np.minimum(t / .002, 1))

    def lead(self, m, d, before=None, bright=.35, depth=.006):
        t = ts(d); f = np.full(len(t), hz(m))
        if before: f = hz(m) + (hz(before) - hz(m)) * np.exp(-t * 38)
        f = f * (1 + depth * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - .18) / .3, 0, 1)); p = 2 * np.pi * np.cumsum(f) / R
        return (np.sin(p) + bright * np.sin(2 * p) + bright * .45 * np.sin(3 * p)) * np.minimum(t / .02, 1) * np.minimum((d - t) / .09, 1)

    def sub(self, m, d, k=1.3, dirt=.18):
        t = ts(d); f = hz(m); return rel((np.sin(2 * np.pi * f * t) + dirt * np.sin(4 * np.pi * f * t) + dirt * .5 * np.sin(6 * np.pi * f * t)) * np.minimum(t / .012, 1) * np.exp(-t * k), 60)

    def kick(self, low=46, punch=2.6, k=11):
        t = ts(.34); return rel(np.sin(2 * np.pi * (low * t + (1 - np.exp(-t * 32)) * punch)) * np.exp(-t * k) * np.minimum(t / .002, 1))

    def rim(self):
        t = ts(.2); return filt(self.rng.standard_normal(len(t)), [900, 4200], "band") * np.exp(-t * 26) * .9 + np.sin(2 * np.pi * 205 * t) * np.exp(-t * 30) * .35

    def clap(self, d=.28, k=17, band=(900, 5200)):
        t = ts(d); n = filt(self.rng.standard_normal(len(t)), list(band), "band"); e = np.exp(-t * k) + sum(np.where(t > s, np.exp(-(t - s) * 170), 0) for s in (0, .011, .022)); return rel(n * e * .6)

    def snare(self):
        t = ts(.42); n = filt(self.rng.standard_normal(len(t)), [500, 7500], "band"); return rel(n * np.minimum(1, np.exp(-(t - .16) * 28)) * np.exp(-t * 4) * .7 + np.sin(2 * np.pi * (185 * t + (1 - np.exp(-t * 60)) * .6)) * np.exp(-t * 20) * .8)

    def hat(self, k=70, low=6500):
        t = ts(.12); return rel(filt(self.rng.standard_normal(len(t)), low, "high") * np.exp(-t * k))


def tide():
    """Slow, warm: electric piano, a round bass, brushes, and the sea coming in every two bars."""
    s = Song(76, 16, 7); rng = s.rng
    CH = [(31, [54, 57, 59, 62, 66]), (30, [52, 57, 61, 64, 66]), (28, [54, 55, 59, 62, 66]), (33, [55, 59, 61, 66, 69]),
          (31, [54, 57, 59, 62, 66]), (30, [52, 57, 61, 64, 66]), (35, [54, 57, 61, 62, 66]), (38, [54, 57, 61, 64, 69])]
    kicks = []
    for b in range(16):
        t0 = b * 4; root, ch = CH[b % 8]; root = root if root > 32 else root + 12
        for i, m in enumerate(ch): s.put("keys", t0 + i * .02 + rng.uniform(0, .008), s.ep(m, s.bar + .5, .8), .16, (i - 2) * .16)
        for m in ch[1::2]: s.put("keys", t0 + 2.5 + rng.uniform(0, .01), s.ep(m, 1.4, .5), .08, .12)
        if b % 2: s.put("keys", t0 + 3.5, s.ep(ch[-1] + 12, 1.3, .5), .055, .35)
        for m in ch[::2]: s.put("pads", t0 - .3, s.pad(m, s.bar + 1.2, 1.), .05)
        if b >= 2:
            for q, d in ((0, 1.5), (2.5, 1.)): s.put("low", t0 + q, s.sub(root, d * s.beat), .22)
        if b >= 4:
            for q in (0, 2.5) + ((3.67,) if b % 4 == 3 else ()): s.put("drums", t0 + q, s.kick(), .29); kicks.append(t0 + q)
            for q in (1, 3): s.put("drums", t0 + q + .02, s.rim(), .17, .08)
            for e in range(8): s.put("drums", t0 + e // 2 + (e % 2) * .58, s.hat(48 if e % 4 == 3 else 85), (.07 if e % 2 else .045) * rng.uniform(.8, 1.1), -.25)
    tune = [(0, 78, 1.5), (1.58, 76, .5), (2.5, 73, 1.5), (4, 74, 1), (5.58, 73, .5), (6.5, 69, 1.5), (8, 71, 1), (9.5, 74, .5), (10.58, 78, 1.4), (12, 76, 2), (14.5, 73, 1),
            (16, 74, 1.5), (17.58, 73, .5), (18.5, 69, 1.5), (20, 76, 1), (21.58, 73, .5), (22.5, 69, 1.5), (24, 78, 1), (25.5, 81, .5), (26.58, 83, 1.4), (28, 81, 3)]
    for q, m, d in tune:
        s.put("tune", 16 + q, s.bell(m, 1.8, 3.), .085, .2 * np.sin(q)); s.put("tune", 48 + q, s.bell(m, 1.8, 3.), .075, -.2 * np.sin(q))
        if q % 4 < 2: s.put("tune", 48 + q + .04, s.bell(m - 12, 1.4, 3.6), .04, .3)
    for b in range(0, 16, 2):      # waves
        t = ts(2 * s.bar); x = t / t[-1]; n = rng.standard_normal((len(t), 2)); swell = np.sin(np.pi * x ** .62) ** 2.2
        out = np.zeros_like(n); K = 10
        for k in range(K):
            c = 280 * 9 ** (k / K); w = np.exp(-((swell - k / K) / .22) ** 2)[:, None]; out += filt(n, [c * .7, c * 1.5], "band") * w
        for c, g in ((0, 1), (1, 1)): s.put("sea", b * 4, out[:, c] * swell, .030, -1 if c == 0 else 1)
    k = s.around(s.bus["keys"] + s.bus["pads"], lambda z: filt(filt(z, 5400), 150, "high", 1)); tt = np.arange(s.n) / R
    k *= 1 + .12 * np.sin(2 * np.pi * tt * round(3.1 * s.n / R) / (s.n / R))[:, None] * [1, -1]
    wet = s.bus["tune"]; dry = .62 * (k + s.bus["low"]) * s.duck(kicks) + .8 * s.bus["drums"] + 1.5 * wet
    return s, dry + s.room(k * .35 + wet * 1.0 + s.bus["drums"] * .07) * .4 + s.echo(wet, 1.5, .34) * .5 + s.bus["sea"]


def planets():
    """Light and quick: wood, claps, a bass that hops, and something like whistling."""
    s = Song(112, 24, 11); rng = s.rng
    CH = [(33, [57, 61, 64, 68, 71]), (30, [57, 61, 64, 66, 73]), (38, [57, 62, 66, 69, 73]), (40, [56, 59, 64, 66, 71])]
    run = [0, 2, 4, 1, 3, 2, 4, 3]; kicks = []
    for b in range(24):
        t0 = b * 4; root, ch = CH[b % 4]
        for e in range(8):
            m = ch[run[(e + b) % 8]] + (12 if e % 4 == 2 else 0); s.put("wood", t0 + e * .5 + rng.uniform(0, .012), s.wood(m), (.17 if e % 2 == 0 else .12) * rng.uniform(.85, 1.1), .5 * np.sin(e * 1.7 + b))
        if b % 4 == 3:
            for i, m in enumerate((76, 80, 83, 88)): s.put("wood", t0 + 3 + i * .25, s.wood(m, .7), .09, -.3 + i * .2)
        for m in ch[:4]: s.put("pads", t0 - .2, s.pad(m, s.bar + .6, .5), .038)
        if b >= 4:
            for q, d, o in ((0, .9, 0), (1.5, .4, 12), (2, .8, 0), (3.5, .4, 7)): s.put("low", t0 + q, s.sub(root + (12 if root < 34 else 0) + (o if o != 7 else 7), d * s.beat, 2.6, .3), .22)
            for q in (0, 2) + ((3.5,) if b % 2 else ()): s.put("drums", t0 + q, s.kick(52, 2.2, 14), .36); kicks.append(t0 + q)
            for q in (1, 3): s.put("drums", t0 + q, s.clap(), .20, .1)
            for e in range(16): s.put("drums", t0 + e * .25, s.hat(95, 7500), (.055 if e % 4 == 2 else .024) * rng.uniform(.8, 1.15), .3)
    A = [(0, 76, .9), (1, 78, .45), (1.5, 80, .9), (3, 76, .9), (4, 73, 1.4), (5.5, 76, .45), (6, 73, 1.6), (8, 74, .9), (9, 76, .45), (9.5, 78, .9), (11, 81, .9), (12, 80, 1.4), (13.5, 78, .45), (14, 76, 1.7)]
    B = [(0, 81, .9), (1, 80, .45), (1.5, 76, 1.2), (3, 80, .9), (4, 78, 1.4), (5.5, 76, .45), (6, 73, 1.6), (8, 78, .9), (9, 81, .45), (9.5, 85, 1.2), (11, 83, .9), (12, 80, 1.9), (14, 76, .9), (15, 78, .9)]
    for start, tune in ((8, A), (12, B), (16, A), (20, B)):
        last = None
        for q, m, d in tune: s.put("lead", start * 4 + q, s.lead(m, d * s.beat, last, .10, .007), .085, .12); last = m
        if start >= 16:
            for q, m, d in tune: s.put("wood", start * 4 + q, s.wood(m + 12, .6), .055, -.35)
    w = s.bus["wood"]; pads = s.around(s.bus["pads"], lambda z: filt(z, 3000)); lead = s.around(s.bus["lead"], lambda z: filt(z, 5200))
    dry = .95 * w + .8 * pads * s.duck(kicks, .55) + .62 * s.bus["low"] * s.duck(kicks, .7, .16) + .8 * s.bus["drums"] + 1.05 * lead
    return s, dry + s.room(w * .5 + lead * .9 + pads * .3 + s.bus["drums"] * .10, 1.5, 4.6, 6000) * .42 + s.echo(lead + w * .25, .75, .36, 4200) * .42


def bus():
    """Late: wide saws, a bass in eighths, a big slow snare, lights passing on both sides."""
    s = Song(92, 20, 23); rng = s.rng
    CH = [(29, [57, 60, 64, 67]), (31, [55, 59, 62, 69]), (33, [57, 60, 64, 71]), (28, [55, 59, 62, 67])]; kicks = []
    for b in range(20):
        t0 = b * 4; root, ch = CH[b % 4]
        for i, m in enumerate(ch):
            x = s.saws(m, s.bar + .5)
            for c in (0, 1): s.put("saws", t0 - .25, x[:, c], .10, -1 if c == 0 else 1)
        for i, m in enumerate([ch[0] + 12, ch[2] + 12, ch[3] + 12, ch[1] + 24]):
            for r in range(2): s.put("sparks", t0 + r * 2 + i * .5, s.bell(m, .9, 5.5), .045, (-.7, .7, -.35, .35)[i])
        if b >= 4:
            for e in range(8):
                t = ts(.46 * s.beat); m = root + 12 + (12 if e in (3, 6) else 0); ph = (hz(m) * t) % 1; x = filt(2 * ph - 1, 420 + 380 * (e % 2 == 0)) * np.exp(-t * 5.5) * np.minimum(t / .004, 1)
                s.put("low", t0 + e * .5, rel(x + .7 * np.sin(2 * np.pi * hz(m - 12 if m > 45 else m) * t) * np.exp(-t * 4), 25), .24)
            for q in (0, 1.5, 2.5) if b % 2 else (0, 2.5): s.put("drums", t0 + q, s.kick(48, 2.4, 10), .42); kicks.append(t0 + q)
            for e in range(8): s.put("drums", t0 + e * .5, s.hat(60 if e % 2 else 110, 7000), (.075 if e % 2 else .04) * rng.uniform(.85, 1.1), .2)
        if b >= 6:
            for q in (1, 3): s.put("snare", t0 + q, s.snare(), .17, -.05)
    tune = [(0, 76, 1.5), (1.5, 72, .5), (2, 74, 1), (3, 76, 1), (4, 74, 2.5), (6.5, 71, .5), (7, 67, 1), (8, 72, 1.5), (9.5, 71, .5), (10, 69, 1), (11, 72, 1), (12, 71, 3.2),
            (16, 76, 1.5), (17.5, 77, .5), (18, 79, 1), (19, 76, 1), (20, 74, 2.5), (22.5, 76, .5), (23, 79, 1), (24, 81, 1.5), (25.5, 79, .5), (26, 76, 1), (27, 72, 1), (28, 71, 3.4)]
    last = None
    for q, m, d in tune: s.put("lead", 48 + q, s.lead(m, d * s.beat * .96, last, .5, .005), .062, 0); last = m
    for q, m, d in tune[:12]: s.put("sparks", 32 + q, s.bell(m, 1.5, 3.4), .06, .15)
    open_ = .5 - .5 * np.cos(2 * np.pi * np.arange(s.n) / s.n)      # darker at the seam, brightest in the middle
    saws = s.bus["saws"]; dark = s.around(saws, lambda z: filt(z, 650)); light = s.around(saws, lambda z: filt(z, 2600)); saws = dark * (1 - .75 * open_[:, None]) + light * (.18 + .55 * open_[:, None])
    saws *= s.duck(kicks, .5, .3); lead = s.around(s.bus["lead"], lambda z: filt(z, 3800))
    dry = .85 * saws + .7 * s.bus["low"] * s.duck(kicks, .55, .14) + .8 * s.bus["drums"] + .85 * s.bus["snare"] + lead + s.bus["sparks"]
    return s, dry + s.room(saws * .3 + lead * .8 + s.bus["sparks"] * .9 + s.bus["snare"] * .9, 2.6, 2.4, 5200) * .42 + s.echo(lead + s.bus["sparks"] * .7, .75, .42, 3600) * .5


SONGS = {"tide": (tide, -1.6), "planets": (planets, -3.2), "bus": (bus, -3.2)}      # with what makes them equally loud
for name in sys.argv[1:] or SONGS:
    make, gain = SONGS[name]
    s, mix = make()
    mix = s.around(mix, lambda z: filt(z, 32, "high"))
    mix = np.tanh(mix / np.percentile(np.abs(mix), 99.9) * .85)
    mix *= .82 / np.abs(mix).max()
    edge = int(.25 * R)      # a little of the loop on both sides, see site/sound.js
    out = Path(__file__).resolve().parents[1] / "site" / "songs" / f"{name}.mp3"
    with tempfile.TemporaryDirectory() as folder:
        wavfile.write(f"{folder}/song.wav", R, (np.concatenate([mix[-edge:], mix, mix[:edge]]) * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{folder}/song.wav", "-af", f"volume={gain}dB", "-c:a", "libmp3lame", "-b:a", "96k", "-map_metadata", "-1", "-id3v2_version", "0", out], check=True)
    print(out.name, round(s.n / R, 2), "seconds")
