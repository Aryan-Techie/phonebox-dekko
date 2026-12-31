"""The computer Dekko runs on. mac.py, linux.py and windows.py answer the same questions; everything else asks `computer`.

  NAME, HELPER, CACHE        what to call it, the words that start the helper, and where things built only to look at go
  tap(words), task(words)    (program, words) for PhoneBox to start: the helper, or what the Tasks page needs. task(words, "stopwatch") is that one's
  DEFAULTS, SCREENSHOTS      settings that differ from config.py's, and what controls.screenshot may be besides a link
  TASKS_FROM, MAY_ASK        where the tasks can be, and what the system may ask when PhoneBox starts to answer in the network
  check(chosen)              raises InstallError when something is missing; returns hints for what would be nice to have
  build_tools(chosen, dry)   puts the helper in place and returns the words that start it
  start_agents(chosen)       our_agents()   is_running(name)   stop_agents()
  end_recording()            ends the screen recorder if it runs, with the film saved
  installed_apps()           open(what)        colours()
  first_config()             a start made of this computer's own apps
  ways()                     (its language as a tag, whether its clock has 24 hours). None for what it does not say
"""
import os
import sys

if sys.platform == "win32":
    from . import windows as computer
elif (os.environ.get("DEKKO_COMPUTER") or sys.platform).lower() == "darwin":      # the tests can ask for the other one
    from . import mac as computer
else:
    from . import linux as computer

__all__ = ["computer"]
