"""The pages of the phones, made from site/phones.json. tools/site.py calls it.

Everything on them is either measured by the maker or worked out here from what was measured."""
import html
import math
import re

REPOSITORY = "https://github.com/Aryan-Techie/phonebox-dekko"
KEY = 19.05      # the distance between two keys of a keyboard, in millimetres


def glass(phone):
    """Width and height of the screen in millimetres."""
    x, y = phone["pixels"]
    k = phone["screen"] * 25.4 / math.hypot(x, y)
    return x * k, y * k


def number(value):
    return f"{value:g}"


def keys(phone):
    """Dekko's fifteen keys on this screen when it lies on its side: five across, three down."""
    short, long = glass(phone)
    return round(long / 5), round(short / 3)


def beside(phone):
    """The phone on its stand and a keyboard behind it, true to scale, as a drawing."""
    w, h, _ = phone["size"]
    short, long = glass(phone)
    wide, out = 15 * KEY, []
    for row, sizes in enumerate(([1] * 13 + [2], [1.5] + [1] * 12 + [1.5], [1.75] + [1] * 11 + [2.25], [2.25] + [1] * 10 + [2.75], [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25])):
        x = 0
        for size in sizes:
            out.append(f'<rect x="{x * KEY + 1:.1f}" y="{row * KEY + 1:.1f}" width="{size * KEY - 2:.1f}" height="{KEY - 2:.1f}" rx="2.4"/>')
            x += size
    left, top = wide + 24, 5 * KEY - w
    keys_ = "".join(f'<rect x="{left + (h - long) / 2 + long / 5 * (i + .5) - 7:.1f}" y="{top + (w - short) / 2 + short / 3 * (j + .5) - 7:.1f}" width="14" height="14" rx="3.4"/>' for i in range(5) for j in range(3))
    top = min(0, top) - 4
    return f'<svg class="scale" viewBox="-6 {top:.1f} {wide + 36 + h:.1f} {5 * KEY - top + 6:.1f}" role="img" aria-label="A keyboard and the {html.escape(phone["name"])} on its side, drawn to the same scale"><g class="board">{"".join(out)}</g><rect class="body" x="{left}" y="{5 * KEY - w:.1f}" width="{h}" height="{w}" rx="9"/><g class="lit">{keys_}</g></svg>'


def rank(phone, phones):
    """How its keys compare with those of the others, in words."""
    area = lambda one: glass(one)[0] * glass(one)[1]  # noqa: E731
    others = [one for one in phones if one["kind"] == phone["kind"] and one["id"] != phone["id"]]
    if len(others) < 9:
        return ""
    smaller = sum(area(one) < area(phone) for one in others)
    if smaller >= len(others) - 1:
        return f" Of the {len(others) + 1} phones in our list hardly one has larger keys."
    if smaller >= len(others) / 2:
        return f" They are larger than on {smaller} of the {len(others) + 1} phones in our list."
    return f" That is one of the smaller screens in our list: {len(others) - smaller} of {len(others) + 1} phones have more room."


def answers(phone, phones):
    """What its owner may want to know, as questions and answers."""
    name, (w, h, d), (across, down) = phone["name"], phone["size"], keys(phone)
    tablet = phone["kind"] == "tablet"
    last = phone["system"] and phone["system"][1]
    major = int(float(last)) if last else None
    asked = []
    text = f"Yes. PhoneBox, which connects the {'tablet' if tablet else 'phone'} to your computer, needs Android 5 or later"
    text += f", and the last version for the {name} is Android {last}." if last else f", and the {name} came with a newer one."
    if major and major < 8:
        text += " Open the Play Store first and update <b>Android System WebView</b>, the part of Android that shows Dekko’s pages. They need version 80 or later."
    if tablet:
        text += " The pages are made for a phone on its side. On a tablet they fill the screen, with larger keys and more air around them."
    asked.append((f"Does Dekko work on the {name}?", text))

    size = f"{across} by {down} mm. A key on a keyboard is about 18 mm wide, so you hit these without looking."
    asked.append(("How large are the keys?", f"Dekko shows 15 of them, five across and three down. On this screen each one can be touched on {size}{rank(phone, phones)} A Stream Deck with 15 keys costs 149.99 dollars. <a href=\"/guides/stream-deck/\">The two side by side</a>"))

    if phone["panel"] == "OLED":
        text = "It has an OLED screen: black is really off, so at night the clock is all you see. An OLED wears where it is lit, though, and a picture that never moves can stay visible. When you leave, Dekko shows a clock that moves by a few pixels, and after half an hour a nearly dark one. Leave that switched on, and keep the brightness low. <a href=\"/guides/burn-in/\">What burn-in is, and how long it takes</a>"
    else:
        text = "It has an LCD, and that is good news for a desk: it does not burn in as an OLED can. Its light shines behind the whole screen, so black is a dark grey in a dark room. PhoneBox can dim that light after a time without a touch."
    asked.append(("Will its screen take it?", text))

    text = f"Its battery held {phone['battery']:,} mAh when it was new." if phone["battery"] else "An old battery does not like to be full all the time."
    text += " Keep it between 20 and 80 percent: PhoneBox can switch a smart plug or a USB port for you. If the back bulges or the screen lifts, stop using it. <a href=\"/guides/plugged-in/\">How to keep an old phone plugged in</a>"
    asked.append(("Can it stay on the cable?", text))

    if major and major < 14:
        asked.append(("It gets no more updates. Is that safe?", f"Android {last} no longer gets security fixes from Google. For a panel that is a risk you can keep small: sign out of your accounts, use the cable or a network of your own, and do not browse with it. <a href=\"/guides/without-updates/\">What to switch off first</a>"))
    return asked


def table(phone):
    w, h, d = phone["size"]
    short, long = glass(phone)
    x, y = phone["pixels"]
    system = phone["system"]
    rows = [("On sale since", phone["year"]), ("Size on its side", f"{number(h)} × {number(w)} × {number(d)} mm"), ("Weight", f'{number(phone["weight"])} g' if phone["weight"] else None), ("Screen", f'{number(phone["screen"])} inch {phone["panel"]}, {y} × {x} pixels'), ("Lit area", f"{long:.0f} × {short:.0f} mm"), ("Android", (f"{system[0]} when new, {system[1]} at the end" if system[0] != system[1] else system[0]) if system else None), ("Battery when new", f'{phone["battery"]:,} mAh' if phone["battery"] else None)]
    return "".join(f'<tr><th scope="row">{name}</th><td>{value}</td></tr>' for name, value in rows if value)


def near(phone, phones):
    """Others of the same maker and age, then others of the same size."""
    others = [one for one in phones if one["id"] != phone["id"]]
    same = sorted((one for one in others if one["maker"] == phone["maker"]), key=lambda one: abs(one["year"] - phone["year"]))[:4]
    like = sorted((one for one in others if one not in same), key=lambda one: abs(one["size"][1] - phone["size"][1]) + 2 * abs(one["size"][0] - phone["size"][0]))[: 8 - len(same)]
    return "".join(f'<li><a href="/phones/{one["id"]}/">{html.escape(one["name"])}</a></li>' for one in same + like)


def phone_pages(out, phones, write, fill, crumbs, share_picture):
    plain = lambda text: html.unescape(re.sub(r"<[^>]+>", "", text))  # noqa: E731
    for phone in phones:
        name, where, asked, (across, down) = phone["name"], f'/phones/{phone["id"]}/', answers(phone, phones), keys(phone)
        system = f', and Android {phone["system"][1]}' if phone["system"] else ""
        body = fill("phone", {
            "id": phone["id"], "name": html.escape(name),
            "kind": phone["kind"],
            "lead": f'Dekko makes it a touch panel for your Mac or Linux computer: 15 keys of {across} by {down} mm, {"an OLED" if phone["panel"] == "OLED" else "an LCD"} screen{system}. The one on this page works, so try it.',
            "answers": "".join(f"<dt>{q}</dt><dd>{a}</dd>" for q, a in asked),
            "drawing": beside(phone), "table": table(phone), "near": near(phone, phones),
            "source": f'Measurements: {"the maker’s own page and " if phone["checked"] else ""}<a href="{phone["source"]}">Wikipedia</a>. The colours are drawn after pictures, so they are close but not exact. <a href="{REPOSITORY}/issues">Tell us</a> if something is wrong.',
        })
        faq = {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": plain(q), "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for q, a in asked]}
        write(out, where, body, f'Turn a {phone["whole"]} into a touch panel for your desk', f'What an old {phone["whole"]} is good for: 15 keys of {across} by {down} mm beside your keyboard, with music, tasks and a clock. Its size, screen, Android version and battery, and what to watch out for.', share_picture("phone-" + phone["id"]), "article", [faq, crumbs(("Phones", "/phones/"), (name, where))], "inner", '<script type="module" src="/phone.js"></script>')


def index(phones):
    """All of them by maker, as links."""
    makers = {}
    for phone in phones:
        makers.setdefault(phone["maker"], []).append(phone)
    return "".join(f'<section class="maker"><h2>{html.escape(maker)}</h2><ul>' + "".join(f'<li data-id="{one["id"]}"><a href="/phones/{one["id"]}/">{html.escape(one["name"])}</a> <small>{one["year"]}</small></li>' for one in sorted(group, key=lambda one: (one["year"], one["name"]))) + "</ul></section>" for maker, group in sorted(makers.items(), key=lambda pair: pair[0].lower()))
