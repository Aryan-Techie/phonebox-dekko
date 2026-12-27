"""The kernel says when something in a folder changes (inotify), so nobody has to look again and again."""
import ctypes
import os

CHANGES = 0x8 | 0x40 | 0x80 | 0x100 | 0x200      # written, moved away, moved here, made, deleted
ONLY_FOLDERS = 0x01000000


class Folders:
    """Waits like any other file. `read` empties it: what exactly changed is not kept, a look at the folder tells."""

    def __init__(self):
        self.libc = ctypes.CDLL(None, use_errno=True)
        self.file = self.libc.inotify_init1(os.O_NONBLOCK | os.O_CLOEXEC)
        if self.file < 0:
            raise OSError(ctypes.get_errno(), "inotify")

    def fileno(self):
        return self.file

    def watch(self, folders):
        """Asking again for a folder does no harm. One that is not there yet is left out, and one that was replaced needs it."""
        for folder in folders:
            self.libc.inotify_add_watch(self.file, os.fsencode(folder), CHANGES | ONLY_FOLDERS)

    def read(self):
        try:
            return bool(os.read(self.file, 65536))
        except BlockingIOError:
            return False

    def close(self):
        os.close(self.file)
