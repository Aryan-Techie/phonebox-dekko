"""Opening things."""
import os
from pathlib import Path


def get_ready():
    """Nothing: whoever starts this on Windows knows the desktop."""


def show(what, name):
    """An address, a file or a folder, in whatever usually opens it."""
    os.chdir(Path.home())      # what opens it starts here
    os.startfile(str(what))
