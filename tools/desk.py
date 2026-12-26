"""Makes the room of the website from the photos in tools/scenes: each photo with more wall and more table around it (a window can be wide or tall),
the phone alone with a hole for its screen, and the four corners of that screen. Run it after a photo has changed:

uv run --with numpy --with opencv-python-headless python tools/desk.py

The outline of the phone comes from macOS (tools/lift.swift)."""
import json
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "desk"
LEFT, TOP, RIGHT, BOTTOM = 700, 780, 700, 620      # how much room is added, in pixels of the photo
FLOOR = np.array([11, 11, 11], np.float32)         # what the table fades to: the page goes on in this colour


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def guided(guide, mask, radius=5, eps=2e-4):
    """Pulls the edge of a rough mask to the edge in the picture."""
    box = lambda a: cv2.blur(a, (2 * radius + 1, 2 * radius + 1))
    mean, low = box(guide), box(mask)
    a = (box(guide * mask) - mean * low) / (box(guide * guide) - mean * mean + eps)
    return np.clip(box(a) * guide + box(low - a * mean), 0, 1)


def screen(photo):
    """The green screen: how much of each pixel is not screen, and the corners its four edges would meet in."""
    blue, green, red = [photo[..., i].astype(np.float32) for i in range(3)]
    much = green - np.maximum(blue, red)
    cover = 1 - np.clip((much - 12) / 190, 0, 1)
    ys, xs = np.nonzero(much > 128)
    left, right, top, bottom = xs.min(), xs.max(), ys.min(), ys.max()
    inside = much > 128

    def edge(across, first, a, b):
        points = []
        for at in range(a, b):
            line = np.nonzero(inside[:, at] if across else inside[at])[0]
            if len(line):
                points.append((at, line[0] if first else line[-1] + 1))
        points = np.array(points, np.float64)
        for _ in range(4):                          # without the round corners
            slope, base = np.polyfit(points[:, 0], points[:, 1], 1)
            off = np.abs(points[:, 1] - slope * points[:, 0] - base)
            points = points[off <= max(1.2, np.percentile(off, 88))]
        return slope, base

    wide, high = right - left, bottom - top
    upper, lower = edge(True, True, left + wide // 5, right - wide // 5), edge(True, False, left + wide // 5, right - wide // 5)
    west, east = edge(False, True, top + high * 45 // 100, bottom - high * 22 // 100), edge(False, False, top + high * 22 // 100, bottom - high * 48 // 100)

    def meet(flat, steep):
        y = (flat[1] + flat[0] * steep[1]) / (1 - flat[0] * steep[0])
        return [steep[0] * y + steep[1], y]
    return cover, [meet(upper, west), meet(upper, east), meet(lower, east), meet(lower, west)]


def wider(photo, edge, shade):
    """More room on every side, made of its bare parts only: the table and the wall left of the phone, the keyboard right of it (from edge on),
    the wall above. The table fades to the floor from the row shade on."""
    photo = photo.astype(np.float32)
    high, wide = photo.shape[:2]
    flat = photo[:, :36].mean(axis=1, keepdims=True)
    flat = cv2.GaussianBlur(np.repeat(flat, 9, axis=1), (0, 0), 3)[:, 4:5]

    away = np.arange(LEFT, 0, -1, dtype=np.float32)                       # left: the photo's edge mirrored for a moment, then only its rows
    near = photo[:, np.clip(away - 1, 0, 35).astype(int)]
    left = near + (flat - near) * smooth(away / 36)[None, :, None]

    keys = photo[:, edge:]                                          # right: the keyboard goes on, softer and softer, and ends in the dark
    away = np.arange(1, RIGHT + 1, dtype=np.float32)
    size = keys.shape[1]
    turn = (away - 1) % (2 * size)
    near = keys[:, np.where(turn < size, size - 1 - turn, turn - size).astype(int)]
    near = cv2.GaussianBlur(near, (0, 0), 5) * smooth(away / 60)[None, :, None] + near * (1 - smooth(away / 60))[None, :, None]
    right = near + (flat * .8 - near) * smooth((away - 60) / 300)[None, :, None]
    big = np.concatenate([left, photo, right], axis=1)

    row = cv2.GaussianBlur(big[:10].mean(axis=0, keepdims=True), (0, 0), 30)[:1]
    wall = row.mean(axis=1)[0]
    away = np.arange(TOP, 0, -1, dtype=np.float32)[:, None, None]
    near = big[np.clip(away[:, 0, 0] - 1, 0, 49).astype(int)]
    above = near + (row - near) * smooth(away / 50)
    above = above + (wall - above) * smooth((away - 60) / (TOP - 60))
    below = np.repeat(cv2.GaussianBlur(big[-1:], (0, 0), 6), BOTTOM, axis=0)
    big = np.concatenate([above, big, below])
    y, x = np.mgrid[0:len(big), 0:big.shape[1]].astype(np.float32)
    out = np.maximum.reduce([TOP - y, LEFT - x, x - LEFT - wide, np.zeros_like(x)])          # no seams on the wall: soft where the photo ends
    only = smooth((out + 40) / 200) * smooth((TOP + high * .36 - y) / 60)
    big += (cv2.GaussianBlur(big, (0, 0), 60) - big) * only[..., None]
    down = smooth((np.arange(len(big), dtype=np.float32) - TOP - shade) / 170)[:, None, None]
    return big * (1 - down) + FLOOR * down, wall


def write(name, picture, quality, wide=0):
    """`wide`: made smaller, to so many pixels."""
    path = Path(tempfile.gettempdir()) / f"{name}.png"
    cv2.imwrite(str(path), np.clip(picture + .5, 0, 255).astype(np.uint8))
    subprocess.run(["cwebp", "-quiet", "-metadata", "none", "-m", "6", "-q", str(quality), "-alpha_q", "90", *(["-resize", str(wide), "0"] if wide else []), str(path), "-o", str(OUT / f"{name}.webp")], check=True)
    path.unlink()
    print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


# what the phone shows on the other pages of the website, and in which photo it does
SHOWN = {"keys": "side", "controls": "side", "music": "desk", "lyrics": "desk", "live": "desk", "tasks": "clock", "agents": "clock", "standby": "clock", "theme": "clock"}


def shown(name, scene, body, places):
    """The phone cut out of its photo, with a page of the panel (tools/screens.mjs) in its screen."""
    page = cv2.imread(str(ROOT / f"build/screens/{name}.png")).astype(np.float32)
    high, wide = page.shape[:2]
    row, col = np.mgrid[0:high, 0:wide].astype(np.float32)
    along = np.clip((col / wide * .34 + 1 - row / high) / 1.34, 0, 1)[..., None]                     # the sheen that home.css lays over the glass
    page = page * .86 + np.array([92, 78, 74], np.float32) * (.06 + .11 * along)
    left, top = places[scene]["phone"][:2]
    corners = np.array(places[scene]["screen"], np.float32) - [left, top]
    middle = corners.mean(axis=0)
    corners = (corners + np.sign(corners - middle) * 1.6).astype(np.float32)
    turn = cv2.getPerspectiveTransform(np.array([[0, 0], [wide, 0], [wide, high], [0, high]], np.float32), corners)
    size, more = body.shape[1::-1], 3                                                                 # laid down three times as large, then made small: smooth edges
    turn = np.diag([more, more, 1.]) @ turn
    big = (size[0] * more, size[1] * more)
    lit = cv2.resize(cv2.warpPerspective(page, turn, big, flags=cv2.INTER_AREA), size, interpolation=cv2.INTER_AREA)
    part = cv2.resize(cv2.warpPerspective(np.ones((high, wide), np.float32), turn, big), size, interpolation=cv2.INTER_AREA)
    alpha = body[..., 3] / 255
    colour = body[..., :3] * alpha[..., None] + lit * (1 - alpha[..., None])
    whole = alpha + part * (1 - alpha)
    write(f"at-{name}", np.dstack([colour / np.maximum(whole, .001)[..., None], whole * 255]), 88)


def main():
    OUT.mkdir(exist_ok=True)
    places, bodies = {}, {}
    with tempfile.TemporaryDirectory() as folder:
        folder = Path(folder)
        subprocess.run(["swiftc", "-O", str(ROOT / "tools/lift.swift"), "-o", str(folder / "lift")], check=True)
        for name, shade in (("side", 830), ("desk", 940), ("clock", 940)):
            subprocess.run(["dwebp", "-quiet", str(ROOT / f"tools/scenes/{name}.webp"), "-o", str(folder / "photo.png")], check=True)
            photo = cv2.imread(str(folder / "photo.png"))
            subprocess.run([str(folder / "lift"), str(folder / "photo.png"), str(folder / "mask")], check=True, stdout=subprocess.DEVNULL)
            cover, corners = screen(photo)
            calm = photo.astype(np.float32)
            calm[..., 1] = np.minimum(calm[..., 1], np.maximum(calm[..., 0], calm[..., 2]))       # no green light left on the edge
            mask = cv2.imread(str(folder / "mask-1.png"), 0)
            mask = cv2.resize(mask, (photo.shape[1], photo.shape[0]), interpolation=cv2.INTER_CUBIC)
            round_ = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
            mask = cv2.morphologyEx((mask > 127).astype(np.uint8) * 255, cv2.MORPH_OPEN, round_(41))      # the cable stays with the room
            solid = cv2.GaussianBlur(cv2.medianBlur(mask, 21), (0, 0), 1.6).astype(np.float32) / 255
            solid = np.clip((solid - .12) / .76, 0, 1)
            edge = guided(cv2.GaussianBlur(calm, (0, 0), .8).mean(axis=2) / 255, solid)
            alpha = np.clip((edge - .15) / .7, 0, 1)
            alpha[cv2.erode(mask, round_(9)) > 0] = 1
            alpha[cv2.dilate(mask, round_(9)) == 0] = 0
            alpha *= cover
            far = np.nonzero(alpha.max(axis=0) > .01)[0][0]
            alpha *= smooth((np.arange(alpha.shape[1]) - far) / 110)                 # the cable goes on in the room: no hard end where the phone moves
            ys, xs = np.nonzero(alpha > .01)
            x0, x1, y0, y1 = max(0, xs.min() - 2), xs.max() + 3, ys.min() - 2, ys.max() + 3
            bodies[name] = np.dstack([calm, alpha * 255])[y0:y1, x0:x1]
            write(f"{name}-phone", bodies[name], 90)
            room, wall = wider(np.clip(calm * cover[..., None], 0, 255), int(x1) + 6, shade)
            write(f"{name}-room", room, 82)
            write(f"{name}-room-small", room, 82, 1536)      # for a phone: it shows a third of the width, and has to unpack all of it
            places[name] = {"room": [room.shape[1], room.shape[0]], "phone": [int(x0 + LEFT), int(y0 + TOP), int(x1 - x0), int(y1 - y0)],
                            "screen": [[round(x + LEFT, 2), round(y + TOP, 2)] for x, y in corners], "wall": [round(float(v)) for v in wall[::-1]]}
    for name, scene in SHOWN.items():
        shown(name, scene, bodies[scene], places)
    lines = ",\n".join(f"  {name}: {json.dumps(place)}" for name, place in places.items())
    (ROOT / "site/places.js").write_text(f"// Where the phone and its screen are in the pictures of site/desk. Made by tools/desk.py.\nexport const PLACES = {{\n{lines},\n}};\n")
    grain = np.random.default_rng(7).normal(128, 26, (160, 160, 1)).repeat(3, axis=2)      # over all of it: a photo that was made larger has none of its own
    write("grain", grain, 60)


main()
