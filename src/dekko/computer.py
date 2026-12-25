"""The computer Dekko runs on. mac.py and linux.py answer the same questions; everything else asks `computer`.

  NAME, HELPER, CACHE        what to call it, the program a tap starts, and where things built only to look at go
  DEFAULTS, SCREENSHOTS      settings that differ from config.py's, and what controls.screenshot may be besides a link
  TASKS_FROM                 where the tasks can be
  check(chosen)              raises InstallError when something is missing; returns hints for what would be nice to have
  build_tools(chosen, dry)   puts the helper in place and returns its path
  start_agents(chosen)       our_agents()   is_running(name)   stop_agents()
  installed_apps()           open(what)        colours()
  first_config()             what config.json holds before anything was changed in it
"""
import os
import platform

if (os.environ.get("DEKKO_COMPUTER") or platform.system()) == "Darwin":      # the tests can ask for the other one
    from . import mac as computer
else:
    from . import linux as computer

__all__ = ["computer"]
