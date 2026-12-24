"""A stand-in for Hyprland: its two sockets, a few windows, and what it was told to do with them."""
import json
import socket
import threading


class FakeHyprland:
    def __init__(self, runtime, lua=True):
        self.folder, self.lua, self.asked, self.listeners, self.locked = runtime / "hypr" / "test", lua, [], [], False
        self.windows = []      # [address, class, title], the newest first
        self.folder.mkdir(parents=True)
        self.links = [self._serve(".socket.sock", self._answer), self._serve(".socket2.sock", self.listeners.append)]

    def _serve(self, name, take):
        link = socket.socket(socket.AF_UNIX)
        link.bind(str(self.folder / name))
        link.listen()

        def accept():
            while True:
                try:
                    take(link.accept()[0])
                except OSError:
                    return
        threading.Thread(target=accept, daemon=True).start()
        return link

    def _answer(self, link):
        with link:
            text = link.recv(4096).decode()
            link.sendall(self.answer(text).encode())

    def answer(self, text):
        if text == "j/clients":
            return json.dumps([{"address": address, "class": kind, "title": title, "focusHistoryID": order, "mapped": True} for order, (address, kind, title) in enumerate(self.windows)])
        if text == "j/activewindow":
            return json.dumps({"address": self.windows[0][0]} if self.windows else {})
        if text == "j/locked":
            return json.dumps({"locked": self.locked})
        if text == "j/monitors":
            return json.dumps([{"name": "one", "dpmsStatus": True}])
        if not text.startswith("dispatch "):
            return "{}"
        words = text[len("dispatch "):]
        if words.startswith("hl.dsp") != self.lua:
            return "error: syntax" if self.lua else "Invalid dispatcher"
        self.asked.append(words)
        window = next(window for window in self.windows if window[0] in words)
        self.windows.remove(window)
        if "close" not in words:
            self.windows.insert(0, window)
        self.tell("activewindowv2>>1")
        return "ok"

    def tell(self, event):
        for link in self.listeners:
            link.sendall(event.encode() + b"\n")

    def close(self):
        for link in [*self.links, *self.listeners]:
            link.close()
