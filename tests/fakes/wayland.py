"""A desktop that speaks only as much Wayland as idle.py does: it lists what it has, and says when the hands leave."""
import socket
import struct
import threading


class FakeWayland:
    def __init__(self, folder, offers=("wl_compositor", "wl_seat", "ext_idle_notifier_v1")):
        self.offers, self.waits, self.bound, self.link = offers, {}, {}, None      # waits: id -> milliseconds
        self.last = 1      # the numbers a program gives its objects have to follow one another
        self.server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.server.bind(str(folder / "wayland-1"))
        self.server.listen()
        threading.Thread(target=self.serve, daemon=True).start()

    def close(self):
        for end in (self.link, self.server):
            if end:
                end.close()

    def send(self, sender, what, body=b""):
        self.link.sendall(struct.pack("=II", sender, (len(body) + 8) << 16 | what) + body)

    def tell(self, quiet, longest=1e12):
        """The hands leave (for up to `longest` ms), or are back."""
        for id, wait in self.waits.items():
            if wait <= longest:
                self.send(id, 0 if quiet else 1)

    def serve(self):
        try:
            self.link, _ = self.server.accept()
            stream = self.link.makefile("rb")
            while True:
                target, word = struct.unpack("=II", stream.read(8))
                self.hear(target, word & 0xFFFF, stream.read((word >> 16) - 8))
        except (OSError, struct.error):
            pass      # closed

    def new(self, id):
        if id != self.last + 1:
            self.send(1, 0, struct.pack("=III", 1, 0, 0))      # and it closes the connection
            raise OSError("not a valid new object id")
        self.last = id

    def hear(self, target, what, body):
        if (target, what) == (1, 1):      # get_registry
            registry, = struct.unpack("=I", body)
            self.new(registry)
            for number, kind in enumerate(self.offers, 1):
                text = kind.encode() + b"\0"
                self.send(registry, 0, struct.pack("=II", number, len(text)) + text + b"\0" * (-len(text) % 4) + struct.pack("=I", 1))
        elif target == 2 and what == 0:      # bind
            number, = struct.unpack_from("=I", body)
            self.new(struct.unpack("=I", body[-4:])[0])
            self.bound[struct.unpack("=I", body[-4:])[0]] = self.offers[number - 1]
        elif self.bound.get(target) == "ext_idle_notifier_v1" and what == 1:
            id, wait, seat = struct.unpack("=III", body)
            assert self.bound[seat] == "wl_seat"
            self.new(id)
            self.waits[id] = wait
