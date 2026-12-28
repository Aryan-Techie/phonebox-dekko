"""Hears what apps ask the desktop to show as a notification. The desktop's own program goes on showing them: this only
listens, on a connection of its own that may never say anything."""
from . import bus

RULE = "type='method_call',interface='org.freedesktop.Notifications',member='Notify'"


class Listener:
    def __init__(self):
        self.bus = bus.Monitor(RULE)

    def fileno(self):
        return self.bus.link.fileno()

    def close(self):
        self.bus.close()

    def read(self):
        """[(app, title, text, whether it takes the place of an earlier one)]. An OSError when the bus has gone."""
        data = self.bus.link.recv(65536)
        if not data:
            raise ConnectionError("the bus closed the connection")
        found = []
        for message in self.bus.take(data):
            values = message.values      # its name, the number of an earlier one, an icon, a title, a text. The rest is not read
            if message.fields.get(bus.MEMBER) == "Notify" and [type(value) for value in values[:5]] == [str, int, str, str, str]:
                found.append((values[0], values[3], values[4], bool(values[1])))
        return found
