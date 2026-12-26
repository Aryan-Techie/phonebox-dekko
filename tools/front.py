"""Makes the pictures of the front page, in site/front: the real phone with its stand and its cable, cut out of the photo, so that it can stand on any
colour, and the pieces of the panel that tools/front.mjs has photographed.

node tools/front.mjs, then: uv run --with numpy --with opencv-python-headless python tools/front.py

The phone, the stand and the plug are the photo's own (tools/scenes/desk.webp), only brighter. The cable goes on to the left as it leaves the photo,
and the shadow is new, because the table it fell on is gone."""
import json
import re
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT, PARTS = ROOT / "site/front", ROOT / "build/front"
MORE, DOWN = 1500, 60      # how far the cable goes on to the left of the photo, and the room for the shadow under it
AT = (5, 174)              # where site/desk/desk-phone.webp lies in the photo: places.js, less the wall that tools/desk.py adds
# seen in the photo: the rim of the stand, and the plug with the beginning of its cable
RIM = np.array([(586, 842), (600, 910), (650, 972), (700, 1005), (770, 1032), (850, 1040), (925, 1030), (990, 995), (1030, 940), (1042, 865), (1032, 805), (1015, 770)], np.float32)
PLUG = [(240, 527), (193, 531), (150, 535), (60, 544), (38, 546), (28, 551), (24, 561), (24, 571), (0, 574)], [(0, 617), (28, 616), (31, 626), (37, 633), (46, 636), (56, 636), (120, 629), (206, 619), (240, 616)]


def load(path):
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(["dwebp", "-quiet", str(path), "-o", folder + "/one.png"], check=True)
        return cv2.imread(folder + "/one.png", cv2.IMREAD_UNCHANGED).astype(np.float32)


def write(name, picture, quality, wide=0, clear=100):
    with tempfile.TemporaryDirectory() as folder:
        cv2.imwrite(folder + "/one.png", np.clip(picture + .5, 0, 255).astype(np.uint8))
        subprocess.run(["cwebp", "-quiet", "-metadata", "none", "-m", "6", "-q", str(quality), "-alpha_q", str(clear), *(["-resize", str(wide), "0"] if wide else []), folder + "/one.png", "-o", str(OUT / f"{name}.webp")], check=True)
    print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def drawn(shape, high, wide):
    """A soft-edged mask of a polygon."""
    big = np.zeros((high * 4, wide * 4), np.uint8)
    cv2.fillPoly(big, [np.round(np.array(shape) * 4).astype(np.int32)], 255, cv2.LINE_AA)
    return cv2.resize(big, (wide, high), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def soft(mask, much):
    return cv2.GaussianBlur(mask, (0, 0), much)


def over(under, colour, alpha):
    """Lays a colour on a picture that is itself clear in places."""
    alpha = alpha[..., None]
    left = under[..., 3:] * (1 - alpha)
    whole = alpha + left
    under[..., :3] = (colour * alpha + under[..., :3] * left) / np.maximum(whole, 1e-4)
    under[..., 3:] = whole


def moved(mask, x, y):
    return cv2.warpAffine(mask, np.float32([[1, 0, x], [0, 1, y]]), mask.shape[::-1])


def cut():
    photo = load(ROOT / "tools/scenes/desk.webp")[..., :3]
    high, wide = photo.shape[:2]
    lifted = np.zeros((high, wide, 4), np.float32)
    body = load(ROOT / "site/desk/desk-phone.webp")
    part = lifted[AT[1]:AT[1] + body.shape[0], AT[0]:AT[0] + body.shape[1]]
    part[:] = body[:part.shape[0], :part.shape[1]]

    # the outline of the case: what was lifted from the photo, without its cable and with an even edge
    solid = (lifted[..., 3] > 128).astype(np.uint8)
    lines, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = cv2.drawContours(np.zeros((high, wide), np.uint8), [max(lines, key=cv2.contourArea)], -1, 1, -1)
    core = cv2.morphologyEx(filled, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (141, 141)))      # without the plug and the clamps
    lines, _ = cv2.findContours(core, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    straight = cv2.fillPoly(np.zeros((high, wide), np.uint8), [cv2.convexHull(max(lines, key=cv2.contourArea))], 1)      # a case has no dents
    clamps = filled & (np.arange(wide)[None] > 640) & (np.arange(wide)[None] < 1180)
    right = np.arange(wide)[None] > 1230      # there the keys behind it left some; elsewhere the lens has bent it a little
    straight = np.where(right, straight, core)
    case = np.clip((soft((straight | clamps).astype(np.float32), 3) - .58) / .24, 0, 1)
    hole = 1 - lifted[..., 3] / 255
    hole[cv2.erode(straight, np.ones((25, 25))) == 0] = 0

    canvas = np.zeros((high + DOWN, wide + MORE, 4), np.float32)
    at = lambda mask: cv2.copyMakeBorder(mask, 0, DOWN, MORE, 0, cv2.BORDER_CONSTANT)      # noqa: E731
    (cx, cy), (width, height), turn = cv2.fitEllipse(RIM)
    disc = drawn(cv2.ellipse2Poly((round(cx * 16), round(cy * 16)), (round((width / 2 - 1) * 16), round((height / 2 - 1) * 16)), round(turn), 0, 360, 1) / 16, high, wide)

    # the light comes from the right, so the shadows lie to the left
    over(canvas, 0, soft(moved(at(case), -70, 150), 70) * .16)
    over(canvas, 0, soft(moved(at(disc), -34, 22), 26) * .34)
    over(canvas, 0, soft(moved(at(disc), -8, 7), 5) * .62)
    grey = photo.mean(axis=2, keepdims=True)
    metal = 255 * (1 - np.exp(-(grey + (photo - grey) * .3) / 255 * 5.2))
    fine = cv2.bilateralFilter(np.clip(metal, 0, 255).astype(np.uint8), 7, 16, 5).astype(np.float32)
    spread = lambda picture: cv2.copyMakeBorder(picture, 0, DOWN, MORE, 0, cv2.BORDER_REPLICATE)      # noqa: E731
    over(canvas, spread(fine), at(disc))

    # the cable: the plug from the photo, then the same cable in a long, flat curve
    upper, lower = PLUG
    far = np.linspace(0, 1, 40)
    curve = lambda y: [(MORE * (1 - t), y + 46 * t - 30 * t * t) for t in far]      # noqa: E731
    run = [(x + MORE, y) for x, y in upper] + curve(574)[1:] + curve(617)[::-1][:-1] + [(x + MORE, y) for x, y in lower]
    cable = drawn(run, high + DOWN, wide + MORE)
    across = np.arange(high + DOWN, dtype=np.float32)[:, None] - (595 + 46 * (t := np.clip((MORE - np.arange(wide + MORE)) / MORE, 0, 1)) - 30 * t * t)[None]
    round_ = 15 + 38 * np.exp(-((across + 10) / 6) ** 2)      # a little light along its upper side
    plug = np.clip(spread(photo.mean(axis=2)) * 2.4 + 8, 0, 90)
    where = np.clip((np.arange(wide + MORE) - MORE - 14) / 16, 0, 1)[None]
    over(canvas, (plug * where + round_ * (1 - where))[..., None].repeat(3, 2), cable)

    # the phone itself, with a hole where its screen is
    front = np.zeros((high, wide, 4), np.float32)
    front[..., :3] = np.clip(255 * (1 - np.exp(-photo / 255 * 1.9)) + 6, 0, 255)
    green = photo[..., 1:2] - np.maximum(photo[..., :1], photo[..., 2:3])
    front[..., :3] = np.where(green > 14, 8, front[..., :3])      # nothing of the green screen
    front[..., 3] = np.clip(case - hole, 0, 1)
    front[..., 3], canvas[..., 3] = front[..., 3] * 255, np.clip(canvas[..., 3], 0, 1) * 255
    return canvas, front


def lit(phone, name):
    """The phone with a page of the panel on its screen."""
    corners = np.array(json.loads(re.search(r"desk: (\{.+?\}),\n", (ROOT / "site/places.js").read_text(encoding="utf-8"))[1])["screen"], np.float32) - (700, 780)
    middle = corners.mean(axis=0)
    corners += np.sign(corners - middle) * 1.2      # a little under the edge of the glass, as screen.js does
    page = cv2.imread(str(PARTS / f"{name}.png")).astype(np.float32)
    high, wide = page.shape[:2]
    size = (phone.shape[1] * 2, phone.shape[0] * 2)
    way = cv2.getPerspectiveTransform(np.float32([(0, 0), (wide, 0), (wide, high), (0, high)]), corners.astype(np.float32) * 2)
    small = lambda picture: cv2.resize(picture, phone.shape[1::-1], interpolation=cv2.INTER_AREA)      # noqa: E731
    page, there = small(cv2.warpPerspective(page, way, size, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)), small(cv2.warpPerspective(np.ones((high, wide), np.float32), way, size))
    out = np.zeros_like(phone)
    alpha = phone[..., 3:] / 255
    whole = np.maximum(alpha, there[..., None])
    out[..., :3] = phone[..., :3] * alpha + page * (1 - alpha)
    out[..., 3:] = whole * 255
    return out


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
    stand, phone = cut()
    near = stand[:, MORE - 40:]
    write("stand", stand, 82, 1900)
    write("stand-hand", near, 80, 900)
    write("phone", phone, 84)
    write("phone-hand", phone, 82, 860)
    for name in ("keys", "clock"):
        write(name, lit(phone, name), 84)
        write(name + "-hand", lit(phone, name), 82, 900)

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
