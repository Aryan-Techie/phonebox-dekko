"""What is different on Windows: the tools in Python that Linux has too, a program that keeps them running, and the Start
menu.

install.ps1 puts Dekko and a Python of its own into %LOCALAPPDATA%\\Dekko. Nothing here needs an administrator:
  app, python-3.x      what install.ps1 brought          bin        the command `dekko`, on your PATH
  data                 SHARE: what `dekko install` writes
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import winreg
from pathlib import Path

from .common import ROOT, SHARE, InstallError, copy_helper, same

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper.windows import api, apps, events, jobs, keeper, pictures, system, theme  # noqa: E402

NAME = "PC"
FOLDER = SHARE.parent
WINDOWLESS = Path(sys.executable).with_name("pythonw.exe")      # Python without a black window
PROGRAM = SHARE / "lib" / "dekko_helper" / "__main__.py"
HELPER = [str(WINDOWLESS), "-m", "dekko_helper"]      # settle() has told this Python where to look
CACHE = FOLDER / "cache"
AT_LOGIN = r"Software\Microsoft\Windows\CurrentVersion\Run"
INSTALLED = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Dekko"
IN_START_MENU = Path(os.environ["APPDATA"]) / r"Microsoft\Windows\Start Menu\Programs\Dekko.lnk"
OLDEST = 17763      # Windows 10, version 1809
ICON_FILES = (".ico",)
DEFAULTS = {
    "browsers": ["default"],
    "recorder": {"folder": "~/Videos"},
    "controls": {"screenshotFolder": "~/Pictures/Screenshots", "focusShortcut": "auto" if system.has_quiet() else None},
}
SCREENSHOTS = ("system",)
TASKS_FROM = ("todoist", "notes")
THEMES = ("desktop",)
WALLPAPERS = True      # behind the pages, with the desktop's theme
MAY_ASK = ("If Windows asks whether networks may access PhoneBox, press Allow. After a Cancel it never asks again: then tick PhoneBoxAgent in "
           "Windows Security > Firewall & network protection > Allow an app through firewall.")


def check(chosen):
    if sys.getwindowsversion().build < OLDEST:
        raise InstallError("Dekko needs Windows 11, or Windows 10 from version 1809 on.")
    if not came_with_installer():
        raise InstallError("On Windows Dekko brings a Python of its own. In PowerShell, from this folder: $env:DEKKO_FROM = $pwd; .\\install.ps1")
    if chosen["recorder"]["enabled"] and not system.can_record():
        raise InstallError("Screen recording needs Windows 11, or Windows 10 from version 1903 on. Set recorder.enabled to false in config.json.")
    return []


def keys_need():
    """Nothing: Windows lets PhoneBox press keys."""


def open(what):      # the same word as on the Mac
    os.startfile(str(what))


def complain(text):
    """For when there is no terminal to say it in: the Start menu opened the settings."""
    api.function("user32", "MessageBoxW", api.ctypes.c_int, api.w.HWND, api.w.LPCWSTR, api.w.LPCWSTR, api.w.UINT)(None, text, "Dekko", 0x30)


# what the first page shows, of the apps that are there: one of each group, the most likely first. By App.key
USUAL = (("Mail", "outlook.exe", "microsoft.outlookforwindows", "thunderbird.exe"), ("Teams", "msteams", "microsoftteams"), ("Slack", "slack.exe", "com.tinyspeck.slackdesktop"), ("Discord", "update.exe", "discord.exe"),
         ("Spotify", "spotify.exe", "spotifyab.spotifymusic"), ("Code", "code.exe", "cursor.exe", "devenv.exe", "idea64.exe", "notepad++.exe"), ("Notes", "obsidian.exe", "notion.exe", "onenote.exe"), ("Word", "winword.exe"),
         ("Excel", "excel.exe"), ("WhatsApp", "5319275a.whatsappdesktop"), ("Telegram", "telegram.exe", "telegrammessengerllp.telegramdesktop"), ("Steam", "steam.exe"), ("Photos", "microsoft.windows.photos"),
         ("Calculator", "microsoft.windowscalculator"), ("Notepad", "microsoft.windowsnotepad", "notepad.exe"), ("Paint", "microsoft.paint", "mspaint.exe"), ("Settings", "windows.immersivecontrolpanel"))
DOCK = (("Files", "microsoft.windows.explorer"), ("Terminal", "microsoft.windowsterminal", "powershell.exe"))


def short(name):
    """As people call it: Teams, not Microsoft Teams, and Outlook without the note that it is the new one."""
    return re.sub(r"^(?:Microsoft|Google) (?=\w)| \((?:new|classic)\)$", "", name)


def first_config():
    """A start made of this computer's own apps: its files, terminal and browser in the dock, and what is well known above."""
    known, browser = {}, apps.browser().lower()
    for app in apps.everything():
        if app.is_shown():
            known.setdefault(app.key if not app.target.startswith("::") else app.id.lower(), app)

    def of(groups):
        return [known[key] for _, *keys in groups for key in [next((key for key in keys if key in known), None)] if key]
    dock = of(DOCK) + [app for app in known.values() if app.target.lower() == browser][:1]
    names = [app.name for app in known.values()]
    shortcuts = {part: [{"name": short(app.name), "app": app.name if names.count(app.name) == 1 else app.id} for app in items] for part, items in (("grid", of(USUAL)[:12]), ("dock", dock))}
    return {"shortcuts": shortcuts, "tasks": {"enabled": False}, "meetings": {"enabled": False}, "recorder": {"enabled": False}}


def ways():
    """The language of the display, and the clock as the user set it for the taskbar."""
    text, number, w = api.ctypes.create_unicode_buffer(85), api.ctypes.c_int, api.w      # no name of a language is longer
    ui = api.function("kernel32", "GetUserDefaultUILanguage", w.WORD)()
    tag = text.value if api.function("kernel32", "LCIDToLocaleName", number, w.DWORD, w.LPWSTR, number, w.DWORD)(ui, text, 85, 0) else None
    time = text.value if api.function("kernel32", "GetLocaleInfoEx", number, w.LPCWSTR, w.DWORD, w.LPWSTR, number)(None, 0x79, text, 85) else None      # the short time
    return tag, "H" in time if time else None


def colours():
    """Windows' own, or None."""
    return theme.read()


def wallpaper():
    """The desktop's wallpaper as the phone gets it, or None."""
    path, _ = theme.wallpaper()
    return pictures.wallpaper(path) if path else None


def installed_apps():
    return [{"name": name} for name in sorted({app.name for app in apps.everything() if app.is_shown()}, key=str.casefold)]


# ---- the tools

def tap(words, part="dekko_helper"):
    """PhoneBox itself turns ~ into the home folder. So its settings hold no name of yours, and no space has to be quoted."""
    home = Path.home()
    return ("~/" + WINDOWLESS.relative_to(home).as_posix() if home in WINDOWLESS.parents else str(WINDOWLESS)), f"-m {part} {words}"


def task(words, part="tasks"):
    return tap(words, "dekko_" + part)


def build_tools(chosen, dry_run):
    """Nothing to build: the helper is Python."""
    target = CACHE if dry_run else SHARE
    copy_helper(target / "lib", "windows")
    (target / "state").mkdir(parents=True, exist_ok=True)
    (target / "state" / apps.KNOWN.name).unlink(missing_ok=True)      # apps may have come and gone
    begin = f"import os, sys; os.environ['DEKKO_HOME'] = {str(target)!r}; sys.path.insert(0, {str(target / 'lib')!r}); from dekko_helper.main import main; main(sys.argv[1:])"
    return [str(WINDOWLESS), "-c", begin] if dry_run else HELPER


# ---- what runs from sign-in on

def start_agents(chosen):
    stop_agents()
    (SHARE / "state").mkdir(parents=True, exist_ok=True)
    agents = {"watcher": [*HELPER, "watch"]}
    if chosen["tasks"]["enabled"]:
        agents["tasks"] = [str(WINDOWLESS), "-m", "dekko_tasks", "watch"]
    if chosen["stopwatch"]["enabled"]:
        agents["stopwatch"] = [str(WINDOWLESS), "-m", "dekko_stopwatch", "watch"]
    for name in agents:
        (SHARE / "state" / f"{name}.log").write_text("", encoding="utf-8")      # one install, one log: it never grows old
    keeper.AGENTS.write_text(json.dumps(agents), encoding="utf-8")
    words = subprocess.list2cmdline([*HELPER, "keep"])
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, AT_LOGIN) as key:
        winreg.SetValueEx(key, "Dekko", 0, winreg.REG_SZ, words)
    for flags in (0x01000008, 0x8):      # apart from this terminal, and from what ends with it, where that is allowed
        try:
            subprocess.Popen(words, cwd=Path.home(), creationflags=flags, close_fds=True)
            break
        except OSError as error:
            problem = error
    else:
        raise InstallError(f"Windows did not start Dekko: {problem}")
    end = time.monotonic() + 10
    while not all(map(is_running, agents)):
        if time.monotonic() > end:
            raise InstallError(f"Dekko's watcher did not start. See {SHARE / 'state' / 'watcher.log'}")
        time.sleep(.05)
    _forget_old_pythons()


def _forget_old_pythons():
    """An update may bring a newer Python. By now nothing on the phone starts the one before, but it may still run this very
    update: a folder in use cannot be renamed, and waits for the next time. A settings page from before the update is the older
    one itself, so the one that `dekko` names stays as well, and so does the one that the version kept for `dekko rollback` needs."""
    kept = [SHARE / name / "install.ps1" for name in ("previous", "previous.new")]
    needed = [version for file in kept if file.exists() for version in re.findall(r"^ *\$version = '([\d.]+)'", file.read_text(encoding="utf-8"), re.M)]
    for folder in FOLDER.glob("python-*"):
        if folder.name not in (WINDOWLESS.parent.name, Path(new_command()[0]).parent.name, *(f"python-{version}" for version in needed)):
            gone = folder.with_name(f"python-gone-{os.getpid()}")
            try:
                folder.rename(gone)
            except OSError:
                continue
            shutil.rmtree(gone, ignore_errors=True)


def our_agents():
    try:
        return sorted(json.loads(keeper.AGENTS.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return []


def is_running(name):
    return jobs.is_running(keeper.job_of(name))


def end_recording():
    """Saves the film of a recorder that runs."""
    now = system.recording()
    if now:
        system.stop_recording(*now)


def stop_agents():
    events.tell(keeper.STOP)
    end = time.monotonic() + 5
    while jobs.is_running(keeper.KEEPER):
        if time.monotonic() > end:
            job = jobs.Job.find(keeper.KEEPER)
            if job:
                job.end()
                job.close()
            break
        time.sleep(.05)
    _delete(winreg.HKEY_CURRENT_USER, AT_LOGIN, "Dekko")
    keeper.AGENTS.unlink(missing_ok=True)


def _delete(root, place, name):
    try:
        with winreg.OpenKey(root, place, 0, winreg.KEY_SET_VALUE) as key:
            winreg.DeleteValue(key, name)
    except OSError:
        pass


# ---- the command, the Start menu, and Windows' list of installed apps. install.ps1 asks for these with `dekko settle`

def came_with_installer():
    return same(ROOT, FOLDER / "app")


def settle(version):
    """Makes Dekko an app like any other on this computer."""
    command, icon = FOLDER / "bin" / "dekko.cmd", FOLDER / "app/dashboard/dekko.ico"
    command.parent.mkdir(parents=True, exist_ok=True)
    # one line, which cmd reads only once: it may be replaced while it runs, by `dekko update`
    command.write_text('@"%~dp0..\\' + f'{WINDOWLESS.parent.name}\\python.exe" "%~dp0..\\app\\dekko" %* && exit /b 0 || exit /b 1\n', encoding="ascii")
    paths = next(WINDOWLESS.parent.glob("python*._pth"))      # where this Python looks for modules, and nowhere else
    known, ours = paths.read_text(encoding="utf-8").splitlines(), os.path.relpath(SHARE / "lib", paths.parent)
    if ours not in known:
        paths.write_text("\n".join([*known, ours]) + "\n", encoding="utf-8")
    _path(lambda folders: _with(folders, str(command.parent)))
    _link(IN_START_MENU, str(WINDOWLESS), f'"{ROOT / "dekko"}" settings', icon, "Your old phone has a new job")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, INSTALLED) as key:
        for name, value in {"DisplayName": "Dekko", "DisplayVersion": version, "DisplayIcon": str(icon), "Publisher": "Aryan Techie", "URLInfoAbout": "https://dekko.aroice.in",
                            "InstallLocation": str(FOLDER), "UninstallString": f'cmd.exe /c ""{command}" uninstall & pause"', "QuietUninstallString": f'"{command}" uninstall'}.items():
            winreg.SetValueEx(key, name, 0, winreg.REG_SZ, value)
        for name, value in {"NoModify": 1, "NoRepair": 1, "EstimatedSize": sum(file.stat().st_size for file in FOLDER.rglob("*") if file.is_file()) // 1024}.items():
            winreg.SetValueEx(key, name, 0, winreg.REG_DWORD, value)


def leave():
    """Takes all of that away again, and Dekko's folder a moment after this program has ended: it runs from there."""
    _path(lambda folders: [folder for folder in folders if folder.lower() != str(FOLDER / "bin").lower()])
    IN_START_MENU.unlink(missing_ok=True)
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, INSTALLED)
    except OSError:
        pass
    for half in FOLDER.glob("new-*"):      # of an installer that was stopped
        shutil.rmtree(half, ignore_errors=True)
    # only what is Dekko's by name, in a folder nobody else has, and not if somebody has installed it again by then. `ping` is how a batch file waits
    parts = " ".join(f'"{FOLDER / name}"' for name in ("app", "bin", "cache", "data", *(path.name for path in FOLDER.glob("python-*"))))
    subprocess.Popen(f'"{os.environ["COMSPEC"]}" /d /s /c "ping -n 4 127.0.0.1 > nul & if not exist "{FOLDER}\\new-*" (reg query "HKCU\\{INSTALLED}" > nul 2> nul || (rmdir /s /q {parts} & rmdir "{FOLDER}"))"', cwd=os.environ["SystemRoot"], creationflags=0x08000000, close_fds=True)


def _with(folders, ours):
    """Ours at the end, but before a last ;, so that taking it away again leaves what was there."""
    end = len(folders) - (folders[-1] == "")
    return folders if ours.lower() in map(str.lower, folders) else [*folders[:end], ours, *folders[end:]]


def _path(change):
    """The user's PATH. It may hold %NAMES% and end with a ;, which have to stay as they are."""
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, "Environment", 0, winreg.KEY_READ | winreg.KEY_WRITE) as key:
        try:
            before, kind = winreg.QueryValueEx(key, "Path")
        except OSError:
            before, kind = "", winreg.REG_EXPAND_SZ
        folders = before.split(";")
        after = change(folders)
        if after != folders:
            winreg.SetValueEx(key, "Path", 0, kind, ";".join(after))
            # tells running programs, so that the next terminal knows it
            api.function("user32", "SendMessageTimeoutW", api.w.LPARAM, api.w.HWND, api.w.UINT, api.w.WPARAM, api.w.LPCWSTR, api.w.UINT, api.w.UINT, api.c_void_p)(0xFFFF, 0x1A, 0, "Environment", 2, 1000, None)


def _link(place, program, words, icon, about):
    link = api.create("00021401-0000-0000-c000-000000000046", "000214f9-0000-0000-c000-000000000046", 1)
    link.do(20, program)
    link.do(11, words)
    link.do(7, about)
    link.do(9, str(Path.home()))
    link.do(17, str(icon), api.ctypes.c_int(0))
    place.parent.mkdir(parents=True, exist_ok=True)
    link.other("0000010b-0000-0000-c000-000000000046").do(6, str(place), api.w.BOOL(True))


def put_in_place(folder):
    """Makes the Dekko in this folder the one of this computer, with its own install.ps1, which brings another Python if it needs
    one. updates.py has proven the folder, or kept it. Returns what went wrong."""
    shell = Path(os.environ["SystemRoot"], r"System32\WindowsPowerShell\v1.0\powershell.exe")
    done = subprocess.run([str(shell), "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(folder / "install.ps1")], capture_output=True, creationflags=0x08000000, check=False,
                          env={**{name: value for name, value in os.environ.items() if name.upper() != "PSMODULEPATH"}, "DEKKO_FROM": str(folder), "DEKKO_UPDATE": "1"})      # PowerShell 7's modules are not for this one
    said = done.stdout + done.stderr
    try:
        said = said.decode("utf-8").strip()
    except UnicodeDecodeError:      # a terminal of its own, with the letters of old
        said = said.decode("oem", "replace").strip()
    return (said or f"install.ps1 ended with {done.returncode}") if done.returncode else None


def new_command():
    """After an update this may be another Python: the one the command names."""
    python = re.search(r"python-[\d.]+", (FOLDER / "bin" / "dekko.cmd").read_text(encoding="ascii"))[0]
    return [str(FOLDER / python / "python.exe"), str(ROOT / "dekko")]
