"""Makes the pictures of the page /overview/ in site/overview: the phone on its desk in the morning and in the evening, and parts of its screens.

node tools/overview.mjs, then: uv run --with numpy --with opencv-python-headless python tools/overview.py

The photos are those of tools/desk.py. For the morning the lamp of the room is turned up and its wall made even, so that it goes on as the page;
the phone, its stand, the cable and the keyboard are the photo's own."""
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DESK, OUT, SCREENS = ROOT / "site/desk", ROOT / "site/overview", ROOT / "build/overview"
PAGE = np.array([222, 223, 223], np.float32)      # the page in overview.css, blue first
LINE = 1212                                        # the row where the wall meets the table


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def load(name):
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(["dwebp", "-quiet", str(DESK / f"{name}.webp"), "-o", folder + "/one.png"], check=True)
        return cv2.imread(folder + "/one.png", cv2.IMREAD_UNCHANGED).astype(np.float32)


def write(name, picture, quality, wide=0):
    with tempfile.TemporaryDirectory() as folder:
        cv2.imwrite(folder + "/one.png", np.clip(picture + .5, 0, 255).astype(np.uint8))
        subprocess.run(["cwebp", "-quiet", "-metadata", "none", "-m", "6", "-q", str(quality), *(["-resize", str(wide), "0"] if wide else []), folder + "/one.png", "-o", str(OUT / f"{name}.webp")], check=True)
    print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def put(room, body, x, y):
    high, wide = body.shape[:2]
    part, alpha = room[y:y + high, x:x + wide], body[..., 3:] / 255
    part[:] = body[..., :3] * alpha + part * (1 - alpha)
    return room


def morning():
    room, body, (left, top) = load("side-room")[..., :3], load("at-keys"), (739, 933)      # places.js
    high, wide = room.shape[:2]
    y, x = np.mgrid[0:high, 0:wide].astype(np.float32)
    cover = np.zeros((high, wide), np.float32)
    cover[top:top + body.shape[0], left:left + body.shape[1]] = body[..., 3]
    bare = ((y < LINE - 26) & (cv2.dilate((cover > 5).astype(np.uint8), np.ones((45, 45))) == 0) & ~((y > 1010) & (x > 2050))).astype(np.float32)      # the wall, without phone and keyboard

    def light(picture, mask):      # how bright the wall is around each spot
        small = [cv2.GaussianBlur(cv2.resize(each, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), 11) for each in (picture * mask, mask)]
        return cv2.resize(small[0] / np.maximum(small[1], 1e-3), (wide, high), interpolation=cv2.INTER_CUBIC)

    grey = room.mean(axis=2, keepdims=True)
    grey = grey + (room - grey) * .35
    even = grey * (PAGE.mean() / np.maximum(light(room.mean(axis=2), bare), 12))[..., None]
    bright = 255 * (1 - (1 - np.clip(grey / 255, 0, 1)) ** 2.3)
    keyboard = (smooth((x - 2030) / 90) * smooth((y - 1000) / 70))[..., None]
    wall = smooth((LINE + 6 - y) / 34)[..., None]
    down = 1 - .10 * smooth((y - 680) / 520)[..., None]      # a wall is a little darker further down
    out = (even * (1 - keyboard) + bright * keyboard) * down * wall + bright * (1 - wall)
    far = np.maximum.reduce([smooth((1130 - x) / 330), smooth((1010 - y) / 230), smooth((x - 2180) / 170) * smooth((1062 - y) / 46)])[..., None] * wall
    out = out * (1 - far) + PAGE * down * far
    row = cv2.GaussianBlur(out[:, 1000:1130].mean(axis=1, keepdims=True), (0, 0), 1.2)
    cable = smooth((95 - np.abs(y - 1385)) / 50)
    left_of = (smooth((1130 - x) / 300) * (1 - cable))[..., None] * (1 - wall)      # the table beside the photo: its own rows, without a seam
    out = out * (1 - left_of) + row * left_of
    grain = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 2.2, (high, wide)).astype(np.float32), (0, 0), .8)
    out += (grain * smooth((y - 640) / 160))[..., None]
    out = put(out, body, left, top)
    write("morning", out[640:1700, 0:2640], 78)
    write("morning-hand", out[850:1700, 925:2325], 78, 1170)


def evening():
    room = put(load("clock-room")[..., :3] * .62, load("at-standby"), 705, 977)
    write("evening", room[610:1860, 0:2330], 78, 2200)
    write("evening-hand", room[700:1950, 660:2090], 78, 1170)


def main():
    OUT.mkdir(exist_ok=True)
    morning()
    evening()
    for path in sorted(SCREENS.glob("*.png")):
        write(path.stem, cv2.imread(str(path)).astype(np.float32), 84)


main()
