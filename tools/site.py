"""Puts the website together in build/site: site/, the demo as it is now, and the pictures it shows. GitHub Pages serves it.

python3 tools/site.py [FOLDER]"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dekko import demo  # noqa: E402

out = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "build" / "site")
shutil.rmtree(out, ignore_errors=True)
shutil.copytree(ROOT / "site", out)
demo.build(out / "demo.html")
(out / "media").mkdir()
for name in ("logo.png", "desk-standby.webp", "social-preview.png"):
    shutil.copy(ROOT / "docs/media" / name, out / "media" / name)
print(out)
