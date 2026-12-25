"""Records the screen and the sound into an .mp4 file, with what Windows has for it: its capture, its mixer, its encoder.

Runs as a program of its own until it is told to stop: python -m dekko_helper.windows.recorder FILE MICROPHONE
"""
import array
import ctypes
import os
import sys
import time
from ctypes import POINTER, byref, c_void_p
from ctypes import wintypes as w

from ..common import log
from . import sound
from .api import Com, create, function, guid

FPS, STILL = 30, 1.0      # pictures a second at most, and seconds after which one that did not change is written again
RATE, CHANNELS = 48000, 2
BEHIND = .25              # seconds the sound is written after it was heard, so that every source has arrived
SECOND = 10_000_000       # Windows counts in tenths of a microsecond
STOP = "Local\\DekkoRecorderStop"

ITEM, ITEMS = "79c3f95b-31f7-4ec2-a464-632ef5d30760", "3628e81b-3cac-4c60-b7f4-23ce0e0c3356"
POOLS = "589b103f-6bbc-5df5-a991-02e28b3b66d5"
DXGI_DEVICE, D3D_DEVICE = "54ec77fa-1377-44e6-8c32-88fd5f44c84c", "a37624ab-8d5f-4650-9d3e-9eae3d9bc670"
SURFACE, TEXTURE = "a9b3d012-3df2-4ee3-b8d1-8695f457d3c1", "6f15aaf2-d208-4e89-9ab4-489535d34f9c"
CLOSABLE = "30d5a829-7fa4-4026-83bb-d75bae4ea99e"
AUDIO_CLIENT, CAPTURE_CLIENT = "1cb9ad4c-dbfa-4c32-b178-c2f568a703b2", "c8adbd64-e71e-48a0-a4de-185c395cd317"

FORMAT = "{:08x}-0000-0010-8000-00aa00389b71".format
VIDEO, AUDIO = FORMAT(0x73646976), FORMAT(0x73647561)
H264, RGB32, PCM, AAC = FORMAT(0x34363248), FORMAT(22), FORMAT(1), FORMAT(0x1610)
MAJOR, SUBTYPE = "48eba18e-f8c9-4687-bf11-0a74c9f96a8f", "f7e34c9a-42e8-4714-b74b-cb29d72c35e5"
BITRATE, INTERLACE = "20332624-fb0d-4d9e-bd0d-cbf6786c102e", "e2724bb8-e676-4806-b4b2-a8d6efb44ccd"
FRAME_SIZE, FRAME_RATE = "1652c33d-d6b2-4012-b834-72030849a37d", "c459a2e8-3d2c-4e44-b132-fee5156c7bb0"
PIXEL_SHAPE, STRIDE = "c6376a1e-8d0a-4027-be45-6d9a0ad39bb6", "644b4e48-1e02-4516-b0eb-c01ca9d49ac6"
A_CHANNELS, A_RATE, A_BITS = "37e48bf5-645e-4c5b-89de-ada9e29b696a", "5faeeae7-0290-4c31-9e8a-c534f68d9dba", "f2deb57f-40fa-4764-aa33-ed4f2d1ff669"
A_BYTES, A_BLOCK = "1aab75c8-cfef-451c-ab95-ac034b8e1731", "322de230-9eeb-43bd-ab7a-ff412251541d"
HARDWARE = "a634a91c-822b-41b9-a494-4de4643612b0"


class SIZE(ctypes.Structure):
    _fields_ = [("wide", ctypes.c_int), ("high", ctypes.c_int)]


class LOOK(ctypes.Structure):      # D3D11_TEXTURE2D_DESC
    _fields_ = [(name, w.UINT) for name in ("wide", "high", "levels", "many", "format", "samples", "quality", "usage", "bind", "access", "misc")]


class BOX(ctypes.Structure):
    _fields_ = [(name, w.UINT) for name in ("left", "top", "front", "right", "bottom", "back")]


class MAPPED(ctypes.Structure):
    _fields_ = [("data", c_void_p), ("row", w.UINT), ("depth", w.UINT)]


class WAVE(ctypes.Structure):
    _pack_ = 1
    _fields_ = [("kind", w.WORD), ("channels", w.WORD), ("rate", w.DWORD), ("bytes", w.DWORD), ("block", w.WORD), ("bits", w.WORD), ("more", w.WORD)]


def now():
    """Windows' steady clock, which its pictures and its sound carry too."""
    ticks, each = ctypes.c_longlong(), ctypes.c_longlong()
    function("kernel32", "QueryPerformanceCounter", w.BOOL, c_void_p)(byref(ticks))
    function("kernel32", "QueryPerformanceFrequency", w.BOOL, c_void_p)(byref(each))
    return ticks.value * SECOND // each.value


def call(com, place, *takes):
    """A method that gives nothing back, not even whether it worked."""
    return lambda *values: ctypes.WINFUNCTYPE(None, c_void_p, *takes)(com.table[place])(com.address, *[value.address if isinstance(value, Com) else value for value in values])


def factory(name, interface):
    """The maker of one of Windows' newer objects."""
    text, found = c_void_p(), c_void_p()
    function("combase", "WindowsCreateString", ctypes.HRESULT, w.LPCWSTR, w.UINT, c_void_p)(name, len(name), byref(text))
    try:
        function("combase", "RoGetActivationFactory", ctypes.HRESULT, c_void_p, c_void_p, c_void_p)(text, byref(guid(interface)), byref(found))
    finally:
        function("combase", "WindowsDeleteString", ctypes.HRESULT, c_void_p)(text)
    return Com(found.value)


# ---- the pictures

class Screen:
    """The screen with the window that is in use, with the pointer on it."""

    def __init__(self):
        device, context = c_void_p(), c_void_p()
        for kind in (1, 5):      # the graphics card, or Windows itself where there is none
            try:
                function("d3d11", "D3D11CreateDevice", ctypes.HRESULT, c_void_p, w.UINT, c_void_p, w.UINT, c_void_p, w.UINT, w.UINT, c_void_p, c_void_p, c_void_p)(
                    None, kind, None, 0x20, None, 0, 7, byref(device), None, byref(context))
                break
            except OSError:
                if kind == 5:
                    raise
        self.device, self.context = Com(device.value), Com(context.value)
        window = function("user32", "GetForegroundWindow", w.HWND)()
        monitor = function("user32", "MonitorFromWindow", c_void_p, w.HWND, w.DWORD)(window, 1)
        inspect = c_void_p()
        function("d3d11", "CreateDirect3D11DeviceFromDXGIDevice", ctypes.HRESULT, c_void_p, c_void_p)(self.device.other(DXGI_DEVICE).address, byref(inspect))
        self.direct = Com(inspect.value).other(D3D_DEVICE)
        self.item = factory("Windows.Graphics.Capture.GraphicsCaptureItem", ITEMS).object(4, c_void_p(monitor), byref(guid(ITEM)))
        size = self.item.get(7, SIZE)
        self.wide, self.high, self.size = size.wide & ~1, size.high & ~1, size      # the encoder wants even numbers
        self.pool = factory("Windows.Graphics.Capture.Direct3D11CaptureFramePool", POOLS).object(6, self.direct, w.INT(87), w.INT(2), size)
        self.session = self.pool.object(10, self.item)
        self.copy = self.device.object(5, byref(LOOK(self.wide, self.high, 1, 1, 87, 1, 0, 3, 0, 0x20000, 0)), None)
        self.session.do(6)

    def take(self):
        """The bytes of a new picture and when it was there, or None if nothing has changed."""
        address = self.pool.get(7, c_void_p)
        if not address:
            return None
        frame = Com(address)
        at = frame.get(7, ctypes.c_longlong)
        texture = Com(frame.object(6).other(SURFACE).get(3, c_void_p, byref(guid(TEXTURE))))
        call(self.context, 46, c_void_p, w.UINT, w.UINT, w.UINT, w.UINT, c_void_p, w.UINT, c_void_p)(
            self.copy, 0, 0, 0, 0, texture, 0, byref(BOX(0, 0, 0, self.wide, self.high, 1)))
        frame.other(CLOSABLE).do(6)
        return at

    def read(self, into):
        mapped = self.context.get(14, MAPPED, self.copy, w.UINT(0), w.UINT(1), w.UINT(0))
        try:
            if mapped.row == self.wide * 4:
                ctypes.memmove(into, mapped.data, mapped.row * self.high)
            else:
                for y in range(self.high):
                    ctypes.memmove(into + y * self.wide * 4, mapped.data + y * mapped.row, self.wide * 4)
        finally:
            call(self.context, 15, c_void_p, w.UINT)(self.copy, 0)

    def close(self):
        for thing in (self.session, self.pool):
            thing.other(CLOSABLE).do(6)


# ---- the sound

class Source:
    """What one device hears (a microphone) or plays (the speakers), from `start` on, in numbers of 16 bits."""

    def __init__(self, way, start):
        self.way, self.start, self.at, self.waiting, self.again = way, start, 0, array.array("h"), 0
        self.client = None
        self.open()

    def open(self):
        self.client = self.box = None
        self.again = time.monotonic() + 1
        try:
            device = sound.current(self.way)
            if not device:
                return
            client = device.com.object(3, byref(guid(AUDIO_CLIENT)), w.DWORD(23), None)
            wave = WAVE(1, CHANNELS, RATE, RATE * CHANNELS * 2, CHANNELS * 2, 16, 0)
            client.do(3, w.DWORD(0), w.DWORD(0x88000000 | (0x20000 if self.way == sound.OUT else 0)), ctypes.c_longlong(SECOND), ctypes.c_longlong(0), byref(wave), None)
            self.box = client.object(14, byref(guid(CAPTURE_CLIENT)))
            client.do(10)
            self.client, self.id = client, device.id
        except OSError as error:
            log(f"recorder: no sound from {'the speakers' if self.way == sound.OUT else 'the microphone'}: {error}")
            self.client = None

    def listen(self):
        """Takes what has come since the last time. A gap, as the speakers have one while nothing plays, stays one."""
        if not self.client:
            if time.monotonic() > self.again:
                self.open()
            return
        try:
            while self.box.get(5, w.UINT):
                data, many, flags, place, clock = c_void_p(), w.UINT(), w.DWORD(), ctypes.c_ulonglong(), ctypes.c_ulonglong()
                self.box.do(3, byref(data), byref(many), byref(flags), byref(place), byref(clock))
                if many.value:
                    piece = array.array("h", bytes(many.value * CHANNELS * 2) if flags.value & 2 else ctypes.string_at(data.value, many.value * CHANNELS * 2))
                    self.add(piece, (clock.value - self.start) * RATE // SECOND)
                self.box.do(4, many)
        except OSError:      # the device is gone, or another one is in use now
            self.open()

    def add(self, piece, at):
        end = self.at + len(self.waiting) // CHANNELS
        if abs(at - end) > RATE // 50:      # more than clocks that differ a little
            if at > end:
                self.waiting.extend(array.array("h", bytes((at - end) * CHANNELS * 2)))
            else:
                piece = piece[(end - at) * CHANNELS:]
        self.waiting.extend(piece)

    def give(self, many):
        """The next `many` moments, silent where nothing was heard."""
        piece = self.waiting[:many * CHANNELS]
        self.waiting, self.at = self.waiting[many * CHANNELS:], self.at + many
        if len(piece) < many * CHANNELS:
            piece.extend(array.array("h", bytes((many * CHANNELS - len(piece)) * 2)))
        return piece

    def close(self):
        if self.client:
            self.client.do(11)


def mix(pieces):
    if len(pieces) == 1:
        return pieces[0]
    if not any(pieces[1]):
        return pieces[0]
    return array.array("h", [-32768 if both < -32768 else 32767 if both > 32767 else both for both in map(int.__add__, *pieces)])


# ---- the file

class File:
    def __init__(self, path, wide, high, sounds):
        function("mfplat", "MFStartup", ctypes.HRESULT, w.ULONG, w.DWORD)(0x20070, 0)
        settings, found = self.kind([(HARDWARE, 1)]), c_void_p()
        function("mfreadwrite", "MFCreateSinkWriterFromURL", ctypes.HRESULT, w.LPCWSTR, c_void_p, c_void_p, c_void_p)(path, None, settings.address, byref(found))
        self.writer = Com(found.value)
        size, rate = wide << 32 | high, FPS << 32 | 1
        shape = [(FRAME_SIZE, size), (FRAME_RATE, rate), (PIXEL_SHAPE, 1 << 32 | 1), (INTERLACE, 2)]
        bits = max(2_500_000, min(40_000_000, wide * high * FPS // 10))      # a screen is mostly still: about 6 Mbit/s for Full HD
        self.video = self.stream([(MAJOR, VIDEO), (SUBTYPE, H264), (BITRATE, bits), *shape], [(MAJOR, VIDEO), (SUBTYPE, RGB32), (STRIDE, wide * 4), *shape])
        self.audio = None
        if sounds:
            shape = [(A_CHANNELS, CHANNELS), (A_RATE, RATE), (A_BITS, 16)]
            self.audio = self.stream([(MAJOR, AUDIO), (SUBTYPE, AAC), (A_BYTES, 24000), *shape],
                                     [(MAJOR, AUDIO), (SUBTYPE, PCM), (A_BYTES, RATE * CHANNELS * 2), (A_BLOCK, CHANNELS * 2), *shape])
        self.writer.do(5)

    @staticmethod
    def kind(values, maker="MFCreateAttributes"):
        found = c_void_p()
        if maker == "MFCreateAttributes":
            function("mfplat", maker, ctypes.HRESULT, c_void_p, w.UINT)(byref(found), len(values))
        else:
            function("mfplat", maker, ctypes.HRESULT, c_void_p)(byref(found))
        made = Com(found.value)
        for name, value in values:
            if isinstance(value, str):
                made.do(24, byref(guid(name)), byref(guid(value)))
            elif name in (FRAME_SIZE, FRAME_RATE, PIXEL_SHAPE):
                made.do(22, byref(guid(name)), ctypes.c_ulonglong(value))
            else:
                made.do(21, byref(guid(name)), w.UINT(value))
        return made

    def stream(self, inside, comes):
        n = self.writer.get(3, w.DWORD, self.kind(inside, "MFCreateMediaType"))
        self.writer.do(4, w.DWORD(n), self.kind(comes, "MFCreateMediaType"), None)
        return n

    def write(self, stream, size, fill, at, long):
        buffer, sample = c_void_p(), c_void_p()
        function("mfplat", "MFCreateMemoryBuffer", ctypes.HRESULT, w.DWORD, c_void_p)(size, byref(buffer))
        buffer = Com(buffer.value)
        place = c_void_p()
        buffer.do(3, byref(place), None, None)
        try:
            fill(place.value)
        finally:
            buffer.do(4)
        buffer.do(6, w.DWORD(size))
        function("mfplat", "MFCreateSample", ctypes.HRESULT, c_void_p)(byref(sample))
        sample = Com(sample.value)
        sample.do(42, buffer)
        sample.do(36, ctypes.c_longlong(at))
        sample.do(38, ctypes.c_longlong(long))
        self.writer.do(6, w.DWORD(stream), sample)

    def close(self):
        self.writer.do(11)
        function("mfplat", "MFShutdown", ctypes.HRESULT)()


# ---- all together

def record(path, microphone, stopped):
    function("ole32", "CoInitializeEx", ctypes.c_long, c_void_p, w.DWORD)(None, 0)
    screen = Screen()
    start = now()
    sources = [Source(way, start) for way in ((sound.OUT, sound.IN) if microphone else (sound.OUT,))]
    file = File(path, screen.wide, screen.high, True)
    size, heard, drawn, first = screen.wide * screen.high * 4, 0, -SECOND, True
    try:
        while True:
            end = stopped()
            at = now() - start
            if at - drawn >= SECOND / FPS * .9:
                new = screen.take()
                if (new or at - drawn >= STILL * SECOND or end) and (new or not first):
                    file.write(file.video, size, screen.read, at if drawn >= 0 else 0, SECOND // FPS)
                    drawn, first = at, False
            for source in sources:
                source.listen()
            until = at * RATE // SECOND - (0 if end else int(BEHIND * RATE))
            if until - heard >= RATE // 50:
                piece = mix([source.give(until - heard) for source in sources]).tobytes()
                file.write(file.audio, len(piece), lambda place: ctypes.memmove(place, piece, len(piece)), heard * SECOND // RATE, (until - heard) * SECOND // RATE)
                heard = until
            if end:
                break
            time.sleep(.004)
    finally:
        for source in sources:
            source.close()
        screen.close()
        file.close()


def main(path, microphone):
    event = function("kernel32", "CreateEventW", w.HANDLE, c_void_p, w.BOOL, w.BOOL, w.LPCWSTR)(None, True, False, STOP)
    waits = function("kernel32", "WaitForSingleObject", w.DWORD, w.HANDLE, w.DWORD)
    record(path, microphone == "1", lambda: waits(event, 0) == 0)


if __name__ == "__main__":
    main(*sys.argv[1:])
