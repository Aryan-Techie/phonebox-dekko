"""Windows itself: its functions and its objects, called through ctypes, so that nothing has to be installed."""
import ctypes
from ctypes import POINTER, byref, c_void_p, c_wchar_p
from ctypes import wintypes as w

_dlls = {}


def function(dll, name, gives, *takes):
    """One of Windows' functions. It has to be told what it takes: a handle or an address would lose its upper half."""
    if dll not in _dlls:
        _dlls[dll] = ctypes.WinDLL(dll, use_last_error=True)
    found = _dlls[dll][name]
    found.restype, found.argtypes = gives, takes
    return found


def wrong():
    """The error of the last function, as an exception."""
    return ctypes.WinError(ctypes.get_last_error())


class GUID(ctypes.Structure):
    _fields_ = [("a", w.DWORD), ("b", w.WORD), ("c", w.WORD), ("d", ctypes.c_ubyte * 8)]


def guid(text):
    a, b, c, d, e = text.split("-")
    return GUID(int(a, 16), int(b, 16), int(c, 16), (ctypes.c_ubyte * 8)(*bytes.fromhex(d + e)))


_start = function("ole32", "CoInitializeEx", ctypes.c_long, c_void_p, w.DWORD)
_create = function("ole32", "CoCreateInstance", ctypes.HRESULT, c_void_p, c_void_p, w.DWORD, c_void_p, POINTER(c_void_p))
_free = function("ole32", "CoTaskMemFree", None, c_void_p)
_clear = function("ole32", "PropVariantClear", ctypes.c_long, c_void_p)


def start():
    """Before the first object in a thread. Again does no harm."""
    _start(None, 2)


def create(kind, interface, where=23):
    """An object of one of Windows' own kinds. `where`: 1 in this process, 4 in Windows' own, 23 wherever it is."""
    start()
    found = c_void_p()
    _create(byref(guid(kind)), None, where, byref(guid(interface)), byref(found))
    return Com(found.value)


def _type(value):
    if isinstance(value, (ctypes._SimpleCData, ctypes.Structure)):
        return type(value)
    return c_wchar_p if isinstance(value, str) else c_void_p


class Com:
    """One of Windows' objects. Its methods have no names here, only their place in its table; one that fails raises an
    OSError."""

    def __init__(self, address):
        self.address = address
        self.table = ctypes.cast(ctypes.cast(address, POINTER(c_void_p))[0], POINTER(c_void_p))

    def __del__(self):
        try:
            ctypes.WINFUNCTYPE(w.ULONG, c_void_p)(self.table[2])(self.address)
        except (AttributeError, TypeError):
            pass      # Python is ending, and Windows takes back everything

    def do(self, place, *values):
        plain = [value.address if isinstance(value, Com) else value for value in values]      # `values` keeps the objects alive until the call is over
        ctypes.WINFUNCTYPE(ctypes.HRESULT, c_void_p, *map(_type, plain))(self.table[place])(self.address, *plain)

    def get(self, place, kind, *values):
        """What the method puts into its last parameter, which is of this kind."""
        found = kind()
        self.do(place, *values, byref(found))
        return found.value if isinstance(found, ctypes._SimpleCData) else found

    def object(self, place, *values):
        return Com(self.get(place, c_void_p, *values))

    def text(self, place, *values):
        address = self.get(place, c_void_p, *values)
        try:
            return ctypes.wstring_at(address) if address else ""
        finally:
            _free(address)

    def other(self, interface):
        """The same thing seen through another of its interfaces."""
        return self.object(0, byref(guid(interface)))


def factory(name, interface):
    """The maker of one of Windows' newer objects."""
    text, found = c_void_p(), c_void_p()
    function("combase", "WindowsCreateString", ctypes.HRESULT, w.LPCWSTR, w.UINT, c_void_p)(name, len(name), byref(text))
    try:
        function("combase", "RoGetActivationFactory", ctypes.HRESULT, c_void_p, c_void_p, c_void_p)(text, byref(guid(interface)), byref(found))
    finally:
        function("combase", "WindowsDeleteString", ctypes.HRESULT, c_void_p)(text)
    return Com(found.value)


def words(com, place, *values):
    """The text a method of such an object gives. They keep their texts in another way than the older ones."""
    text = com.get(place, c_void_p, *values)
    try:
        return function("combase", "WindowsGetStringRawBuffer", c_wchar_p, c_void_p, c_void_p)(text, None) or "" if text else ""
    finally:
        function("combase", "WindowsDeleteString", ctypes.HRESULT, c_void_p)(text)


# ---- properties of windows, devices and files

class KEY(ctypes.Structure):
    _fields_ = [("set", GUID), ("n", w.DWORD)]


class VALUE(ctypes.Structure):
    _fields_ = [("kind", w.WORD), ("_", w.WORD * 3), ("number", ctypes.c_ulonglong), ("__", ctypes.c_ulonglong)]


def key(set, n):
    return KEY(guid(set), n)


def read(store, which):
    """A text or a number from a property store, or None."""
    value = store.get(5, VALUE, byref(which))
    try:
        if value.kind == 31:
            return ctypes.wstring_at(value.number) if value.number else ""
        return value.number & 0xFFFFFFFF if value.kind in (3, 19) else None
    finally:
        _clear(byref(value))


# ---- processes

_open = function("kernel32", "OpenProcess", w.HANDLE, w.DWORD, w.BOOL, w.DWORD)
_close = function("kernel32", "CloseHandle", w.BOOL, w.HANDLE)
_path = function("kernel32", "QueryFullProcessImageNameW", w.BOOL, w.HANDLE, w.DWORD, c_wchar_p, POINTER(w.DWORD))
_package = function("kernel32", "GetApplicationUserModelId", w.LONG, w.HANDLE, POINTER(w.UINT), c_wchar_p)


def program(process):
    """(path of the program, id of the app if it is one from the Store) of a process, by its number."""
    handle = _open(0x1000, False, process)      # may only ask
    if not handle:
        return "", ""
    try:
        path, size = ctypes.create_unicode_buffer(1024), w.DWORD(1024)
        id, length = ctypes.create_unicode_buffer(256), w.UINT(256)
        return path.value if _path(handle, 0, path, byref(size)) else "", id.value if _package(handle, byref(length), id) == 0 else ""
    finally:
        _close(handle)
