"""Hears what apps ask the desktop to show as a notification. The desktop's own program goes on showing them: this only
listens, on a connection of its own that may never say anything. On GNOME, apps made with GTK have a way of their own."""
from . import bus

RULES = ["type='method_call',interface='org.freedesktop.Notifications',member='Notify'",
         "type='method_call',interface='org.gtk.Notifications',member='AddNotification'"]


def _text(value):
    return value if isinstance(value, str) else ""


def _told(member, values):
    """(app, title, text, whether it takes the place of an earlier one, the id of the app), with "" for what it does not say.
    None if it is no notification: any program may send anything."""
    kinds = [type(value) for value in values]
    if member == "Notify" and kinds[:5] == [str, int, str, str, str]:      # its name, the number of an earlier one, an icon, a title, a text, its buttons, more about it
        more = values[6] if kinds[6:7] == [dict] else {}
        return values[0], values[3], values[4], bool(values[1]), _text(more.get("desktop-entry"))
    if member == "AddNotification" and kinds == [str, str, dict]:      # its id, what it calls the notification, the notification
        return "", _text(values[2].get("title")), _text(values[2].get("body")), False, values[0]
    return None


class Listener:
    def __init__(self):
        self.bus = bus.Monitor(RULES)

    def fileno(self):
        return self.bus.link.fileno()

    def close(self):
        self.bus.close()

    def read(self):
        """What `_told` makes of each new one. An OSError when the bus has gone."""
        data = self.bus.link.recv(65536)
        if not data:
            raise ConnectionError("the bus closed the connection")
        return list(filter(None, (_told(message.fields.get(bus.MEMBER), message.values) for message in self.bus.take(data))))
