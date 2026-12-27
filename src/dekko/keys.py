"""Key combinations: read as people write them, handed on as PhoneBox names them. PhoneBox presses them, not Dekko."""
import re

from .computer import computer

MODIFIERS = {"ctrl": "ctrl", "control": "ctrl", "ctl": "ctrl", "⌃": "ctrl", "shift": "shift", "⇧": "shift", "alt": "alt", "option": "alt", "opt": "alt", "⌥": "alt",
             "win": "win", "windows": "win", "super": "win", "meta": "win", "cmd": "win", "command": "win", "⌘": "win"}
NAMED = set("enter tab esc space backspace delete insert home end pageup pagedown up down left right printscreen minus equals comma period slash semicolon "
            "bracketleft bracketright numpadmultiply numpadadd numpadsubtract numpaddecimal numpaddivide numpadenter".split())
NOT_ON_MAC = set("nexttrack prevtrack mute volumeup volumedown numlock".split())      # PhoneBox has no way to press them there
OTHER_NAMES = {"return": "enter", "escape": "esc", "del": "delete", "bksp": "backspace", "pgup": "pageup", "pgdn": "pagedown", "print": "printscreen",
               "-": "minus", "=": "equals", ".": "period", "/": "slash", ";": "semicolon", "[": "bracketleft", "]": "bracketright",
               "play": "playpause", "pause": "playpause", "next": "nexttrack", "previous": "prevtrack", "volup": "volumeup", "voldown": "volumedown"}
MOST = 20


def for_phonebox(text):
    """ "Cmd+Shift+S" as "win+shift+s". Several, one after another, have commas between them. ValueError says what is wrong."""
    presses = [_press(part) for part in re.sub(r"\+\s*,", "+comma", text).split(",")]
    if len(presses) > MOST:
        raise ValueError(f"holds at most {MOST} combinations")
    return ", ".join(presses)


def _press(text):
    names = [part.strip().lower() for part in text.split("+")]
    if "" in names:
        raise ValueError(f"has a “{text.strip()}” in which a key is missing")
    held = [MODIFIERS[name] for name in names if name in MODIFIERS]
    pressed = [OTHER_NAMES.get(name, name) for name in names if name not in MODIFIERS]
    for name in pressed:
        if name in NOT_ON_MAC and computer.NAME == "Mac":
            raise ValueError(f"has “{name}”, which cannot be pressed on a Mac")
        if not _is_key(name):
            raise ValueError(f"has “{name}”, which is no key Dekko knows")
    if len(pressed) > 1:
        raise ValueError(f"has “{text.strip()}”, with more than one key besides Ctrl, Shift, Alt and {'Cmd' if computer.NAME == 'Mac' else 'Win'}. Commas go between combinations")
    if not pressed and computer.NAME == "Mac":
        raise ValueError(f"has “{text.strip()}”, which needs another key with it")
    return "+".join([*dict.fromkeys(held), *pressed])


def _is_key(name):
    last = 20 if computer.NAME == "Mac" else 24
    return (re.fullmatch(r"[a-z0-9]|numpad[0-9]", name) is not None or name in NAMED or name == "playpause" or name in NOT_ON_MAC
            or (re.fullmatch(r"f[1-9][0-9]?", name) is not None and int(name[1:]) <= last))
