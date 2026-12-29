"""A small window on the computer that asks for one line of text, such as the name of something to spend time on. The phone
has no part in what is typed: it only says that somebody wants to.

Each system draws the window itself, so there is nothing to install. On Linux it is the desktop's program for it, where there
is one. The installer copies this file next to dekko_stopwatch.py.
"""
import importlib
import os
import shutil
import subprocess
import sys
import time

LONGEST = 100      # characters of a name
AT_ONCE = .7       # seconds. A program that gives up this soon had no window: nobody is that quick with Escape

MAC = """function run(words) {
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  app.activate();
  try {
    const said = app.displayDialog(words[0], { withTitle: 'Dekko', defaultAnswer: '', buttons: ['Cancel', 'Start'], defaultButton: 'Start', cancelButton: 'Cancel', givingUpAfter: Number(words[1]) });
    return said.gaveUp ? '' : said.textReturned;
  } catch (_) { return ''; }
}"""

# no double quotes in it: they do not survive the way through the command line
WINDOWS = """Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$form = New-Object Windows.Forms.Form -Property @{ Text = 'Dekko'; Font = (New-Object Drawing.Font 'Segoe UI', 10); AutoScaleMode = 'Dpi'; ClientSize = (New-Object Drawing.Size 400, 142); TopMost = $true; StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; MinimizeBox = $false }
$label = New-Object Windows.Forms.Label -Property @{ Text = '%s'; AutoSize = $true; Location = (New-Object Drawing.Point 16, 16) }
$line = New-Object Windows.Forms.TextBox -Property @{ MaxLength = 100; Width = 368; Location = (New-Object Drawing.Point 16, 48) }
$start = New-Object Windows.Forms.Button -Property @{ Text = 'Start'; DialogResult = 'OK'; Size = (New-Object Drawing.Size 92, 32); Location = (New-Object Drawing.Point 194, 94) }
$cancel = New-Object Windows.Forms.Button -Property @{ Text = 'Cancel'; DialogResult = 'Cancel'; Size = (New-Object Drawing.Size 92, 32); Location = (New-Object Drawing.Point 292, 94) }
$form.Controls.AddRange(@($label, $line, $start, $cancel)); $form.AcceptButton = $start; $form.CancelButton = $cancel
$form.Add_Shown({ $form.Activate(); $null = $line.Focus() })
if ($form.ShowDialog() -eq 'OK') { $line.Text } else { exit 1 }"""


def _ready():
    """Linux: whoever starts this may know nothing of the desktop."""
    try:
        importlib.import_module("dekko_helper.linux.programs").get_ready()
    except ImportError:      # only in tests
        pass


def programs(text, seconds):
    """What can ask here, the best one first, each with what it is told."""
    if sys.platform == "darwin":
        return [["/usr/bin/osascript", "-l", "JavaScript", "-e", MAC, text, str(seconds)]]
    if sys.platform == "win32":
        return [["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", WINDOWS % text.replace("'", "''")]]
    _ready()
    zenity, kdialog = ["zenity", "--entry", "--title=Dekko", f"--text={text}", "--ok-label=Start"], ["kdialog", "--title", "Dekko", "--inputbox", text, ""]
    there = [["omarchy-menu-input", text], *([kdialog, zenity] if "KDE" in os.environ.get("XDG_CURRENT_DESKTOP", "") else [zenity, kdialog])]
    return [one for one in there if shutil.which(one[0])]


def ask(text, seconds, goes_on=lambda: True):
    """What somebody typed, in one line. Nothing if they closed the window, or did not answer, or `goes_on` says no in the meantime.
    None if no program here could open one."""
    end = time.monotonic() + seconds
    for command in programs(text, seconds):
        said = _ask(command, end, goes_on)
        if said is not None:
            return said
    return None


def _ask(command, end, goes_on):
    begun = time.monotonic()
    try:
        window = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError:
        return None
    while True:
        try:
            said, _ = window.communicate(timeout=.2)
            if window.returncode == 0:
                return clean(said.decode("utf-8", "replace"))
            return None if time.monotonic() - begun < AT_ONCE else ""
        except subprocess.TimeoutExpired:
            if goes_on() and time.monotonic() < end:
                continue
        window.terminate()
        try:
            window.communicate(timeout=2)
        except subprocess.TimeoutExpired:
            window.kill()
        if command[0] == "omarchy-menu-input":      # Omarchy's own shell draws that one, and does not hear that nobody waits any more
            subprocess.run(["omarchy-shell", "-q", "shell", "hide", "omarchy.menu"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        return ""


def clean(text):
    """One line without what cannot be seen. A comma stands between two names in `dekko settings`, so there is none in a name."""
    text = "".join(letter if letter.isprintable() else " " if letter.isspace() else "" for letter in text.replace(",", " "))
    return " ".join(text.split())[:LONGEST].strip()
