"""Sound outputs and the volume."""
import ctypes
import re
from ctypes import byref
from ctypes import wintypes as w

from ..common import log, number
from .api import create, function, guid, key, read

DEVICES = ("bcde0395-e52f-467c-8e3d-c4579291692e", "a95664d2-9614-4f35-a746-de8db63617e6")
POLICY = ("870af99c-171d-4f9e-af0d-e63df40c2bc9", "f8679f50-850a-41cf-9c72-430f290290c8")      # what Windows' own settings use to choose an output; it is not documented
VOLUME = guid("5cdf2c82-841e-4546-9722-0cf74078229a")
NAME = key("a45c254e-df1c-4efd-8020-67d146a850e0", 2)              # "Speakers", or the name of a screen
MAKER = key("026e516e-b814-414b-83cd-856d6fef4822", 2)             # "Realtek(R) Audio", "Studio Buds"
BUS = key("a45c254e-df1c-4efd-8020-67d146a850e0", 24)
FORM = key("1da5d803-d492-4edd-8c23-e0c0ffee7f0e", 0)
HEADPHONES, SCREEN = (3, 5), 9      # values of FORM
BUILT_IN = ("HDAUDIO", "INTELAUDIO", "ACP", "SOUNDWIRE", "PCI", "ACPI", "ROOT", "VMBUS")
OUT, IN = 0, 1


class Device:
    def __init__(self, com):
        self.com, self.id = com, com.text(5)

    def values(self):
        store = self.com.object(4, w.DWORD(0))
        return {name: read(store, which) for name, which in (("name", NAME), ("maker", MAKER), ("bus", BUS), ("form", FORM))}

    def volume(self):
        return self.com.object(3, byref(VOLUME), w.DWORD(23), None)


def devices(way):
    """Those that are plugged in and not switched off."""
    found = create(*DEVICES).object(3, w.DWORD(way), w.DWORD(1))
    return [Device(found.object(4, w.UINT(i))) for i in range(found.get(3, w.UINT))]


def current(way=OUT):
    try:
        return Device(create(*DEVICES).object(4, w.DWORD(way), w.DWORD(1)))
    except OSError:      # there is none
        return None


class POWER(ctypes.Structure):
    _fields_ = [("plugged", ctypes.c_ubyte), ("battery", ctypes.c_ubyte), ("percent", ctypes.c_ubyte), ("saver", ctypes.c_ubyte), ("left", w.DWORD), ("full", w.DWORD)]


def is_laptop():
    power = POWER()
    function("kernel32", "GetSystemPowerStatus", w.BOOL, ctypes.c_void_p)(byref(power))
    return not power.battery & 128      # 128: has no battery


def _is_built_in(values):
    return (values["bus"] or "").upper().startswith(BUILT_IN)


def _kind(values):
    """Which drawing stands for it on the phone."""
    if values["form"] in HEADPHONES:
        return "headphones"
    if values["form"] == SCREEN:
        return "monitor"
    return "laptop" if _is_built_in(values) and values["form"] == 1 and is_laptop() else "speaker"


def _name(values):
    """Windows calls them "Speakers (Realtek(R) Audio)" and "Headphones (Studio Buds)". For what is built in the first half
    says more, for what was bought the second."""
    name, maker = (values["name"] or "").strip(), re.sub(r"^\d+- ?", "", values["maker"] or "").strip()
    plain = re.search(r"\busb\b.*\b(audio|sound|pnp)\b", maker, re.I)      # what cheap ones are called
    if values["form"] == SCREEN or _is_built_in(values) or plain or not maker:
        return name or maker or "Output"
    return maker


def outputs(hidden):
    """What the controls page shows. `hidden` are parts of names the user never wants to see."""
    now, found = current(), []
    for device in devices(OUT):
        values = device.values()
        name, on = _name(values), bool(now) and device.id == now.id
        if on or not any(part.casefold() in f"{name} {values['name']} {values['maker']}".casefold() for part in hidden):
            found.append({"n": number(device.id), "name": name, "kind": _kind(values), "on": on})
    names = [item["name"] for item in found]
    return [{**item, "name": f"{item['name']} {names[:i].count(item['name']) + 1}"} if names.count(item["name"]) > 1 else item for i, item in enumerate(found)]


def choose(wanted):
    """What plays already moves along: apps that follow the default do so by themselves."""
    id = next((device.id for device in devices(OUT) if number(device.id) == wanted), None)
    if not id:
        return log(f"no sound output {wanted}")
    policy = create(*POLICY)
    for role in (0, 1, 2):      # sounds of Windows, music, calls
        policy.do(13, id, w.DWORD(role))


def set_volume(percent):
    percent, now = max(0, min(100, percent)), current()
    if now:
        volume = now.volume()
        volume.do(7, ctypes.c_float(percent / 100), None)
        if percent:
            volume.do(14, w.BOOL(False), None)
