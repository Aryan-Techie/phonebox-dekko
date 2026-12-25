"""Sound outputs and the volume, through PipeWire's or PulseAudio's pactl."""
import json

from ..common import log, number
from .programs import output


def _sinks():
    try:
        return json.loads(output(["pactl", "-f", "json", "list", "sinks"]) or "[]")
    except ValueError:
        return []


def _kind(sink):
    """Which drawing stands for it on the phone."""
    values = sink.get("properties") or {}
    port = next((port for port in sink.get("ports") or [] if port.get("name") == sink.get("active_port")), {})
    words = " ".join(str(word) for word in (sink.get("description"), values.get("device.form_factor"), port.get("type"), port.get("name"))).lower()
    if any(word in words for word in ("headphone", "headset", "earbud", "buds", "airpods", "hands-free")):
        return "headphones"
    if "hdmi" in words or "displayport" in words:
        return "monitor"
    if values.get("device.bus") == "bluetooth" or values.get("device.api") == "bluez5":
        return "speaker" if "speaker" in words else "headphones"
    return "laptop" if values.get("device.form_factor") == "internal" and "speaker" in words else "speaker"


def _name(sink):
    """"Built-in Audio Analog Stereo" says less than the port it plays through: "Speaker"."""
    text = sink.get("description") or sink.get("name") or "Output"
    if (sink.get("properties") or {}).get("device.form_factor") == "internal" or text.startswith("Built-in Audio"):
        port = next((port for port in sink.get("ports") or [] if port.get("name") == sink.get("active_port")), {})
        return port.get("type") or text
    return text


def _is_plugged_in(sink):
    ports = sink.get("ports") or []
    return not ports or any(port.get("availability") != "not available" for port in ports)


def outputs(hidden):
    """What the controls page shows. `hidden` are parts of names the user never wants to see."""
    now, found = (output(["pactl", "get-default-sink"]) or "").strip(), []
    for sink in _sinks():
        name, on = _name(sink), sink.get("name") == now
        if on or _is_plugged_in(sink) and not any(part.casefold() in f"{name} {sink.get('description')}".casefold() for part in hidden):
            found.append({"n": number(sink["name"]), "name": name, "kind": _kind(sink), "on": on})
    return found


def choose(wanted):
    sink = next((sink["name"] for sink in _sinks() if number(sink["name"]) == wanted), None)
    if not sink:
        return log(f"no sound output {wanted}")
    output(["pactl", "set-default-sink", sink])
    for line in (output(["pactl", "list", "short", "sink-inputs"]) or "").splitlines():      # what plays already moves along
        fields = line.split("\t")
        if fields[0].isdigit() and "-" not in fields[2:3]:      # "-": the output of a filter, which has to stay where it is
            output(["pactl", "move-sink-input", fields[0], sink])


def set_volume(percent):
    percent = max(0, min(100, percent))
    if output(["pactl", "set-sink-volume", "@DEFAULT_SINK@", f"{percent}%"]) is None:
        output(["wpctl", "set-volume", "@DEFAULT_AUDIO_SINK@", f"{percent}%"])
    if percent:
        output(["pactl", "set-sink-mute", "@DEFAULT_SINK@", "0"])
