"""Locks the screen for real and looks whether the stopwatch hears of it. For GitHub's Macs only: nobody unlocks them again."""
import ctypes
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from dekko import stopwatch  # noqa: E402

if not os.environ.get("GITHUB_ACTIONS"):
    sys.exit("This locks the screen of the computer it runs on. It is meant for GitHub's.")
if stopwatch.is_locked():
    sys.exit("The stopwatch takes a screen for locked that is not.")
ctypes.CDLL("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login").SACLockScreenImmediate()
for tenth in range(150):
    if stopwatch.is_locked():
        print(f"Locked, and the stopwatch knew after {tenth / 10} s.")
        break
    time.sleep(.1)
else:
    sys.exit("The screen is locked, and the stopwatch does not know.")
