"""What a tap on the phone does on the computer, and what keeps the phone up to date, on Linux and Windows. Only Python's
own library, so nothing has to be installed or built. (A Mac has its own in Swift, in mac/.)

What is the same everywhere is in this folder, what only one system knows in linux/ and windows/. Those have files of the
same names, which answer the same questions:

  programs   get_ready(), show(address or file, name)
  apps       find(name) with .owns(kind) and .start(), site_owns(site, kind), open_site(site)
  desktop    find() with .windows(), .show(), .close(), .is_dark(); toggle(desktop, windows, those of one app)
  sound      outputs(hidden), choose(number), set_volume(percent)
  live       microphone(ignored), camera_runs(), toggle_mute(ignored), muted(), unmute()
  system     the buttons of the controls page, is_locked(desktop), quiet()
  commands   start(id), stop(id), run(item, agent, changed), is_running(id)
  pictures   icon(app or file, target, size), cover(data)
  theme      read(), stamp()
  ears       tell_watcher(what), and Ears: what the watcher waits with
"""
import importlib
import sys


def part(name):
    """This system's half of the helper. Loaded when it is needed: a tap should not wait for what it does not use."""
    return importlib.import_module(f"{__name__}.{'windows' if sys.platform == 'win32' else 'linux'}.{name}")
