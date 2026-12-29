"""Windows: which there are, which is in front, showing and closing one."""
import ctypes
from collections import namedtuple
from ctypes import byref
from ctypes import wintypes as w

from .api import GUID, create, function, program

# `order` counts from the window in front (0) to the one at the back. `front`: it has the keyboard now. `process`: the number
# of the program it belongs to
Window = namedtuple("Window", "id kind title order front process", defaults=(0,))

NAMES = ("660b90c8-73a9-4b58-8cae-355b7f55341b", "de25675a-72de-44b4-9373-05170450c140")      # what the taskbar asks which app a window belongs to; it is not documented
DESKTOPS = ("aa509086-5ca9-4c25-8f95-589d3c07b48a", "a5cd92ff-29be-454c-8d04-d82879fb3f1b")
EACH = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)

_each = function("user32", "EnumWindows", w.BOOL, EACH, w.LPARAM)
_is_visible = function("user32", "IsWindowVisible", w.BOOL, w.HWND)
_is_small = function("user32", "IsIconic", w.BOOL, w.HWND)
_owner = function("user32", "GetWindow", w.HWND, w.HWND, w.UINT)
_style = function("user32", "GetWindowLongW", w.LONG, w.HWND, ctypes.c_int)
_attribute = function("dwmapi", "DwmGetWindowAttribute", w.LONG, w.HWND, w.DWORD, ctypes.c_void_p, w.DWORD)
_length = function("user32", "GetWindowTextLengthW", ctypes.c_int, w.HWND)
_text = function("user32", "GetWindowTextW", ctypes.c_int, w.HWND, w.LPWSTR, ctypes.c_int)
_process = function("user32", "GetWindowThreadProcessId", w.DWORD, w.HWND, ctypes.POINTER(w.DWORD))
_front = function("user32", "GetForegroundWindow", w.HWND)
_root = function("user32", "GetAncestor", w.HWND, w.HWND, w.UINT)
_popup = function("user32", "GetLastActivePopup", w.HWND, w.HWND)
_to_front = function("user32", "SetForegroundWindow", w.BOOL, w.HWND)
_change = function("user32", "ShowWindowAsync", w.BOOL, w.HWND, ctypes.c_int)
_post = function("user32", "PostMessageW", w.BOOL, w.HWND, w.UINT, w.WPARAM, w.LPARAM)


def process_of(window):
    id = w.DWORD()
    _process(window, byref(id))
    return id.value


def handles():
    """All windows, the one in front first."""
    found = []
    _each(EACH(lambda window, _: found.append(window) or True), 0)
    return found


class Desktop:
    def __init__(self):
        self.names, self.desktops = self._object(NAMES), self._object(DESKTOPS)

    @staticmethod
    def _object(which):
        try:
            return create(*which, 1)
        except OSError:
            return None

    def _is_in_taskbar(self, window):
        style = _style(window, -20)
        if not _is_visible(window) or style & 0x80 or (_owner(window, 4) and not style & 0x40000):      # a tool's window, or one that belongs to another
            return False
        hidden = w.DWORD()
        _attribute(window, 14, byref(hidden), 4)
        return not hidden.value or hidden.value == 2 and self._is_on_another_desktop(window)

    def _is_on_another_desktop(self, window):
        """Its window is hidden just as that of an app from the Store that sleeps."""
        try:
            return bool(self.desktops) and not self.desktops.get(3, w.BOOL, w.HWND(window)) and any(bytes(self.desktops.get(4, GUID, w.HWND(window))))
        except OSError:
            return False

    def kind(self, window):
        """The id of its app, or the path of its program when that has no id of its own."""
        try:
            id = self._name(window)
        except (OSError, AttributeError):      # AttributeError: this Windows does not have it
            id = ""
        return id if id and "\\" not in id else program(process_of(window))[0]

    def _name(self, window):
        text, yes = ctypes.c_void_p(), [w.BOOL() for _ in range(3)]
        self.names.do(5, w.HWND(window), byref(text), *map(byref, yes))
        try:
            return ctypes.wstring_at(text.value) if text.value else ""
        finally:
            function("ole32", "CoTaskMemFree", None, ctypes.c_void_p)(text)

    def windows(self):
        found, front = [], _front()
        front = front and _root(front, 3)
        for window in handles():
            if self._is_in_taskbar(window):
                size = _length(window) + 1
                title = ctypes.create_unicode_buffer(size)
                _text(window, title, size)
                found.append(Window(window, self.kind(window), title.value, len(found), window == front, process_of(window)))
        return found

    def show(self, window):
        if _is_small(window.id):
            _change(window.id, 9)
        _to_front(_popup(window.id) or window.id)

    def hide(self, window):
        """Down to the taskbar, as a click on its button there does. What was in front before is in front again."""
        _change(window.id, 6)

    def close(self, window):
        _post(window.id, 0x10, 0, 0)

    def screen(self):
        return None


def find():
    return Desktop()


def newest(mine):
    return min(mine, key=lambda window: (bool(_is_small(window.id)), window.order))


def toggle(desktop, windows, mine):
    """Shows the window of `mine` that was used last. When one of them is in front already, it goes back to the taskbar."""
    front = next((window for window in mine if window.front), None)
    desktop.hide(front) if front else desktop.show(newest(mine))
