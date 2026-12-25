"""./dekko pair: shows Dekko on an iPhone, an iPad or anything else with a browser.

PhoneBox can serve its panel to browsers in the same network. That is off until somebody turns it on, which this does when
asked to. PhoneBox does the rest: the encryption, the one-time code, and the list of paired browsers in its own settings.
"""
import json
import re
import sys
import time

from . import installer, phonebox, settings
from .common import ME, InstallError, write_private
from .computer import computer

EXPLAINED = ("An iPhone, an iPad or any other browser needs PhoneBox to answer in your network, and it does not yet. It would then listen on "
             "port {port} of this computer, encrypted, and let in only devices you pair with a code. `uninstall` turns it off again.")


def turn_on(box, wait=40):
    """Lets PhoneBox answer browsers in this network, and waits until it does. What was set before is kept for `uninstall`."""
    before, revision = box.settings()
    after, changed = settings.open_panel(before)
    if changed:
        state = installer.read_state()
        write_private(installer.STATE_FILE, json.dumps({**state, "lanBefore": {**changed, **(state.get("lanBefore") or {})}}))
        box.save(after, revision)
    end, restarted = time.monotonic() + wait, False
    while time.monotonic() < end:
        try:
            lan = box.lan()
            if lan.get("portProblem"):
                raise InstallError(f"PhoneBox cannot use its port in your network: {lan['portProblem']}")
            if lan.get("active") and not lan.get("restartNeeded"):
                return
            if not restarted:
                box.restart()
                restarted = True
        except phonebox.PhoneBoxError:
            if not restarted:
                raise
        time.sleep(.3)
    raise InstallError("PhoneBox did not come back after its restart. Start it again, then run this once more.")


def code(box):
    """PhoneBox's offer for one browser, or {"enabled": False}. Its other addresses are named only if they can be this
    network's or a VPN's: 172.16 to 172.31 are nearly always Docker's own."""
    offer = box.new_code()
    first, *others = offer.get("urls") or ["https://<this computer>:8766/panel/"]
    return {**offer, "urls": [first, *(url for url in others if not re.match(r"https://172\.(1[6-9]|2\d|3[01])\.", url))][:3]}


def newest(browsers):
    return max(browsers, key=lambda browser: browser.get("created") or 0, default={}).get("name") or "The device"


def drawn(svg):
    """PhoneBox's QR code for a terminal, two rows in each line. Empty if PhoneBox ever draws it in another way."""
    size, runs = re.search(r'viewBox="0 0 (\d+) \1"', svg or ""), re.findall(r"M(\d+) (\d+)h(\d+)v1h-\3z", svg or "")
    if not size or not runs:
        return ""
    dark = {(int(x) + i, int(y)) for x, y, width in runs for i in range(int(width))}
    return "\n".join("\x1b[38;5;16;48;5;231m" + "".join(" ▀▄█"[((x, y) in dark) + 2 * ((x, y + 1) in dark)] for x in range(int(size[1]))) + "\x1b[0m"
                     for y in range(0, int(size[1]), 2))


def run(box, yes=False):
    """The command: says what to do on the device and waits for it. Returns the exit code."""
    if not installer.read_state().get("version"):
        raise InstallError(f"Dekko is not in PhoneBox yet. First: {ME} install")
    offer = code(box)
    if not offer["enabled"]:
        print(EXPLAINED.format(port=box.lan().get("port", 8766)))
        if not yes and input("Turn it on? PhoneBox restarts once. [y/N] ").strip().lower() not in ("y", "yes"):
            return 1
        turn_on(box)
        offer = code(box)
    if sys.stdout.isatty() and drawn(offer.get("qr")):
        print("\n" + drawn(offer["qr"]))
    address, *others = offer["urls"]
    print(f"\n1. Point the device's camera at this, or open {address}" if sys.stdout.isatty() else f"\n1. Open {address}")
    if others:
        print("   If it does not open there, try " + " or ".join(others))
    print("2. The browser warns once, because the certificate is PhoneBox's own. In Safari: Show Details, visit this website.\n"
          f"   The certificate's fingerprint starts with {offer.get('check')}.\n"
          f"3. Type the code {offer['code']}. It works once, for five minutes.\n\n" + (computer.MAY_ASK and computer.MAY_ASK + "\n\n") + "Waiting for the device. Ctrl-C ends it.")
    try:
        while time.time() * 1000 < offer["expiresAt"]:
            answer = box.pairings()
            if answer["claims"] > offer["claims"]:
                print(f"“{newest(answer['browsers'])}” is paired, and Dekko is on it.\n"
                      "For the full screen: Share, Add to Home Screen. So that it stays on: Settings, Display & Brightness, Auto-Lock, Never.")
                return 0
            time.sleep(1)
    finally:
        box.cancel_code(offer["attempt"])
    print(f"The code has ended. For a new one: {ME} pair", file=sys.stderr)
    return 1
