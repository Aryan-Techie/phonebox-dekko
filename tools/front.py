"""Makes the pictures of the front page, in site/front: the phone on its stand, cut out of a studio photo, so that it can stand on any colour, and the
pieces of the panel that tools/front.mjs has photographed.

node tools/front.mjs, then: uv run --with numpy --with opencv-python-headless python tools/front.py

The photo (tools/scenes/studio.webp) was made with an image generator, with an empty green screen. What the screen shows is always the real panel."""
import json
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT, PARTS = ROOT / "site/front", ROOT / "build/front"
SCREEN = 252, 255, 1285, 717      # where the empty screen is in tools/scenes/studio.webp: left, top, right, bottom. front.js and front.css know it, too
ROUND = 24                        # its corners
TOP, END = 215, 915               # the part of the photo with the phone, its stand and the shadow
WIRE = 478, 520                   # and in it the cable, where it leaves the photo


def load(path):
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(["dwebp", "-quiet", str(path), "-o", folder + "/one.png"], check=True)
        return cv2.imread(folder + "/one.png", cv2.IMREAD_UNCHANGED).astype(np.float32)


def write(name, picture, quality, wide=0, clear=100):
    with tempfile.TemporaryDirectory() as folder:
        cv2.imwrite(folder + "/one.png", np.clip(picture + .5, 0, 255).astype(np.uint8))
        subprocess.run(["cwebp", "-quiet", "-metadata", "none", "-m", "6", "-q", str(quality), "-alpha_q", str(clear), *(["-resize", str(wide), "0"] if wide else []), folder + "/one.png", "-o", str(OUT / f"{name}.webp")], check=True)
    print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def cut():
    """The phone of the studio photo without its paper. The paper was one smooth sheet and the phone is black, so what is darker than the sheet is phone
    or shadow, and both can stand on any other colour. Red tells best: the sheet is full of it."""
    photo = load(ROOT / "tools/scenes/studio.webp")[..., :3] / 255
    high, wide = photo.shape[:2]
    blue, green, red = np.moveaxis(photo, 2, 0)
    screen = green - np.maximum(red, blue) > .02
    photo = np.where(screen[..., None], np.minimum(photo, np.maximum(red, blue)[..., None] * .35), photo)
    left, top, right, bottom = SCREEN
    inside = np.zeros((high, wide), bool)
    inside[top - 3:bottom + 3, left - 3:right + 3] = True
    photo[inside & screen] = 0

    y, x = np.mgrid[0:high, 0:wide].astype(np.float32)
    x, y = x / wide - .5, y / high - .5
    near = cv2.dilate((photo.sum(axis=2) < 1.3).astype(np.uint8), np.ones((53, 53))) > 0
    sure = (red > .86) & (blue < .5) & (y < .3) & ~near
    terms = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y, x ** 3, y ** 3, x * x * y, x * y * y], axis=-1)
    sheet = terms @ np.linalg.lstsq(terms[sure], photo[..., 2][sure], rcond=None)[0]
    dark = np.clip(1 - photo[..., 2] / sheet, 0, 1)

    lines, _ = cv2.findContours(cv2.morphologyEx((dark > .55).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    body = cv2.drawContours(np.zeros((high, wide), np.uint8), [one for one in lines if cv2.contourArea(one) > 800], -1, 1, -1)
    core = cv2.erode(body, np.ones((5, 5)))
    alpha = np.where(core > 0, 1, np.where(body > 0, np.clip((dark - .3) / .45, 0, 1), np.clip((dark - .018) / .98, 0, 1)))
    # without the light that the sheet threw back on it
    grey = (photo * (.35, .4, .25)).sum(axis=2)
    out = np.dstack([np.where(body > 0, np.clip(grey, 0, 1), 0)[..., None].repeat(3, 2), alpha]) * 255
    return out[TOP:END].astype(np.float32)


def lit(phone, name, mirrored=False):
    """The phone with a page of the panel on its screen, twice as large as the photo, for the letters."""
    big = cv2.resize(phone, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    wide = phone.shape[1]
    left, right = (wide - SCREEN[2], wide - SCREEN[0]) if mirrored else (SCREEN[0], SCREEN[2])
    left, top, right, bottom = [2 * each for each in (left, SCREEN[1] - TOP, right, SCREEN[3] - TOP)]
    page = cv2.resize(cv2.imread(str(PARTS / f"{name}.png")).astype(np.float32), (right - left, bottom - top), interpolation=cv2.INTER_AREA)
    mask = np.zeros((bottom - top, right - left), np.uint8)
    cv2.rectangle(mask, (ROUND * 2, 0), (right - left - ROUND * 2, bottom - top), 255, -1)
    cv2.rectangle(mask, (0, ROUND * 2), (right - left, bottom - top - ROUND * 2), 255, -1)
    for x in (ROUND * 2, right - left - ROUND * 2 - 1):
        for y in (ROUND * 2, bottom - top - ROUND * 2 - 1):
            cv2.circle(mask, (x, y), ROUND * 2, 255, -1, cv2.LINE_AA)
    much = mask[..., None].astype(np.float32) / 255
    big[top:bottom, left:right, :3] = page * much + big[top:bottom, left:right, :3] * (1 - much)
    return np.clip(big, 0, 255)


def piece(picture, box, inside=None):
    """One card of the panel, with nothing around its round corners."""
    scale = box["scale"]
    x, y, width, height = [round(box[key] * scale) for key in ("x", "y", "width", "height")]
    corner = [float(each.replace("px", "")) * scale for each in box["round"].split()]
    corner = (corner * 4)[:4]
    part, big = picture[y:y + height, x:x + width, :3], 4
    mask = np.ones((height * big, width * big), np.uint8) * 255
    for at, one in enumerate(corner):
        side = round(one * big)
        if side:
            quarter = np.zeros((side, side), np.uint8)
            cv2.circle(quarter, (side, side), side, 255, -1, cv2.LINE_AA)
            quarter = [quarter, quarter[:, ::-1], quarter[::-1, ::-1], quarter[::-1]][at]
            rows, columns = slice(0, side) if at < 2 else slice(-side, None), slice(0, side) if at in (0, 3) else slice(-side, None)
            mask[rows, columns] = quarter
    alpha = cv2.resize(mask, (part.shape[1], part.shape[0]), interpolation=cv2.INTER_AREA).astype(np.float32)
    return np.dstack([part, alpha]), (x, y)


def main():
    OUT.mkdir(exist_ok=True)
    (OUT / "../stand").mkdir(exist_ok=True)
    phone = cut()
    cv2.imwrite(str(PARTS / "body.png"), np.clip(phone + .5, 0, 255).astype(np.uint8))      # for tools/studio.mjs
    for name in ("apps", "clock"):
        whole = lit(phone, name)
        write(name, whole, 84, 2300)
        write(name + "-hand", whole, 80, 1100)
    write("wire", phone[WIRE[0] - TOP:WIRE[1] - TOP, 2:10], 90)

    # the other pages have their words on the left, so there the cable leaves to the right: the same phone, mirrored, but not its screen
    turned = phone[:, ::-1]
    for name, shown in (("keys", "apps"), ("standby", "clock"), ("off", None), *((each, f"stand-{each}") for each in ("music", "lyrics", "tasks", "agents", "live", "controls", "theme", "month"))):
        whole = lit(turned, shown, mirrored=True) if shown else turned
        write(f"../stand/{name}", whole, 84, 1900 if shown else 0)
        write(f"../stand/{name}-hand", whole, 80, 1000)

    shot = lambda name: cv2.imread(str(PARTS / f"{name}.png")).astype(np.float32)      # noqa: E731
    boxes = json.loads((PARTS / "pieces.json").read_text(encoding="utf-8"))
    boxes["sessions"][0]["height"] = 274      # without the empty end of the list, as high as the two accounts beside it
    for name in ("sessions", "today", "task-menu"):
        write(name, piece(shot(name), boxes[name][0])[0], 84)
    for name, box in zip(("claude", "codex"), boxes["limits"], strict=True):
        write(name, piece(shot("limits"), box)[0], 84)
    for name in ("controls", "controls-hand"):
        whole = shot(name)
        page = np.zeros((*whole.shape[:2], 4), np.float32)
        for box in boxes[name]:
            part, (x, y) = piece(whole, box)
            page[y:y + part.shape[0], x:x + part.shape[1]] = part
        edge = round(min(box["x"] for box in boxes[name]) * boxes[name][0]["scale"])
        write(name, page[edge:-edge, edge:-edge], 84)
    for name in ("live", "live-off"):      # the upper edge of the screen, between the first icon and the last
        write(name, shot(name)[:round(150 * 3), round(115 * 3):round(665 * 3)], 84)
    write("music", shot("music"), 82)
    write("music-hand", shot("music-hand"), 82)
    write("tablet", shot("tablet"), 80, 1500)

    # one screen in five themes: a column of icons for each, or a row where the screen stands
    names = ["dekko", "tokyo-night", "latte", "gruvbox", "rose-pine"]
    lying = [shot(f"theme-{name}") for name in names]
    wide = lying[0].shape[1]
    write("themes", np.hstack([one[:, wide * at // 5:wide * (at + 1) // 5] for at, one in enumerate(lying)]), 84)
    rows = [("dekko", 0, 180), ("tokyo-night", 180, 319), ("latte", 319, 459), ("rose-pine", 590, 700)]      # the rows of icons and the dock, in the panel's own pixels
    write("themes-hand", np.vstack([shot(f"theme-hand-{name}")[round(top * 2.4):round(end * 2.4)] for name, top, end in rows]), 84)

    settings = load(ROOT / "docs/media/settings.webp")
    write("settings", settings, 80, 1800)


if __name__ == "__main__":
    main()
