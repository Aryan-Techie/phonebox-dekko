"""Asks Windows which notifications there are, and gives those that are new. Windows shows them as before. It would say by
itself when one comes, but only to programs with a package of their own, so it is asked every two seconds."""
import ctypes
import time

from ..common import log
from . import api

LISTENER, STATICS = "Windows.UI.Notifications.Management.UserNotificationListener", "ff6123cf-4386-4aa3-b73d-b804e5b63b23"
ASYNC = "00000036-0000-0000-c000-000000000046"
ALLOWED, TOAST = 1, 1
LONG = 15      # seconds without a look, after which all there is counts as old: the phone was away


def _wait(operation, seconds=2):
    """What Windows hands over when it is ready: an object."""
    state, end = operation.other(ASYNC), time.monotonic() + seconds
    while not (now := state.get(7, ctypes.c_int)):      # 0 it is at it, 1 done, 2 given up, 3 failed
        if time.monotonic() > end:
            raise OSError("Windows does not say which notifications there are")
        time.sleep(.005)
    if now != 1:
        raise OSError("Windows did not say which notifications there are")
    return operation


def _all(list):
    return [list.object(6, ctypes.c_uint(i)) for i in range(list.get(7, ctypes.c_uint))]


class Listener:
    def __init__(self):
        api.start()
        self.listener, self.seen, self.may = api.factory(LISTENER, STATICS).object(6), None, True
        self.asked, self.read_at = None, 0

    def _is_allowed(self):
        """In Windows' settings, under privacy. Where nobody has decided yet, Windows is told to ask, and nothing waits for it."""
        may = self.listener.get(7, ctypes.c_int)
        if may == 0:
            self.asked = self.asked or self.listener.object(6)
            return False
        if self.may and may != ALLOWED:
            log("Windows lets no app read notifications. It is in its settings: Privacy & security > Notifications")
        self.may = may == ALLOWED
        return self.may

    def read(self):
        """[(app, title, text, False, the id of the app)] since the last time. What was there before the first time is old."""
        if not self._is_allowed():
            return []
        there = {one.get(8, ctypes.c_uint): one for one in _all(_wait(self.listener.object(10, ctypes.c_uint(TOAST))).object(8))}
        now = time.monotonic()
        new = [] if self.seen is None or now - self.read_at > LONG else [one for id, one in there.items() if id not in self.seen]
        self.seen, self.read_at = set(there), now
        return [notice for one in new if (notice := self._told(one))]

    @staticmethod
    def _told(one):
        try:
            info = one.object(7)
            id, app = api.words(info, 7), api.words(info.object(8), 6)
        except OSError:      # a program Windows has no name for
            id = app = ""
        try:
            looks = _all(one.object(6).object(8).object(8))
            texts = [api.words(text, 6) for text in _all(looks[0].object(11))] if looks else []
        except OSError:      # it went away in this very moment
            return None
        return app, texts[0] if texts else "", " ".join(texts[1:]), False, id
