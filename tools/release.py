#!/usr/bin/env python3
"""Makes the files of a release and signs them. It publishes nothing: at the end it says what to type for that.

  python3 tools/release.py key       once: makes the key that signs, and writes its public half to src/dekko/release.pub
  python3 tools/release.py build     dekko-X.Y.Z.zip, release.json and release.json.sig from the last commit, in build/release
  python3 tools/release.py verify    checks what is in build/release the way every Dekko does
  python3 tools/release.py verify --published    the same with what is on GitHub now

docs/RELEASING.md is the whole way from a change to a release.
"""
import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dekko import __version__, updates  # noqa: E402
from dekko.common import InstallError  # noqa: E402

KEY = Path(os.environ.get("DEKKO_RELEASE_KEY", "~/.config/dekko-release/key")).expanduser()
OUT = ROOT / "build/release"
FILES = (f"dekko-{__version__}.zip", "release.json", "release.json.sig")
VERSIONS = 8      # how many of them release.json tells the news of; who comes from an older one gets all eight


def git(*words, text=True):
    return subprocess.run(["git", "-C", str(ROOT), *words], check=True, capture_output=True, text=text).stdout


def key():
    if KEY.exists():
        sys.exit(f"{KEY} is there already. A second key goes into src/dekko/release.pub beside the first, and signs from the release after that.")
    KEY.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-C", updates.PURPOSE, "-f", str(KEY)], check=True)      # asks for a passphrase
    kind, value = KEY.with_name("key.pub").read_text(encoding="ascii").split()[:2]
    updates.KEYS.write_text(f"{kind} {value} {updates.PURPOSE}\n", encoding="ascii")
    print(f"Made {KEY}. Keep a copy where this computer cannot lose it: without it nobody's Dekko takes an update from you, and all have to be installed anew.\n"
          f"Its public half is in {updates.KEYS.relative_to(ROOT)}. Commit that.")


def build():
    if git("status", "--porcelain"):
        sys.exit("There are changes that are not committed. A release is made from a commit.")
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    top = re.search(r"^## (\d+\.\d+\.\d+) \((\d{4}-\d\d-\d\d)\)$", changelog, re.M)
    tested = (ROOT / "docs/TESTING.md").read_text(encoding="utf-8")
    if not top or top[1] != __version__ or f"state of version {__version__}." not in tested:
        sys.exit(f"src/dekko/__init__.py says {__version__}, CHANGELOG.md {top[1] if top else 'nothing'}, and docs/TESTING.md has to say the same.")
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.iterdir():
        old.unlink()
    archive = git("archive", "--format=zip", f"--prefix=dekko-{__version__}/", "HEAD", text=False)
    parts = re.split(r"^(?=## )", changelog, flags=re.M)[1:VERSIONS + 1]
    release = {"name": "dekko", "version": __version__, "date": top[2], "commit": git("rev-parse", "HEAD").strip(),
               "archive": {"name": FILES[0], "size": len(archive), "sha256": hashlib.sha256(archive).hexdigest()}, "news": "".join(parts).strip()}
    (OUT / FILES[0]).write_bytes(archive)
    (OUT / "release.json").write_text(json.dumps(release, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    subprocess.run(["ssh-keygen", "-q", "-Y", "sign", "-f", str(KEY), "-n", updates.PURPOSE, str(OUT / "release.json")], check=True)
    verify(lambda path: (OUT / path.rpartition("/")[2]).read_bytes())
    (OUT / "notes.md").write_text(re.sub(r"\A## .*\n+", "", parts[0]).strip() + "\n", encoding="utf-8")
    print(f"\nNothing is published. When it should be, in this order (docs/RELEASING.md says why):\n"
          f"  git tag v{__version__} && git push origin v{__version__}\n"
          f"  gh release create v{__version__} --verify-tag --title 'Dekko {__version__}' --notes-file build/release/notes.md {' '.join(f'build/release/{name}' for name in FILES)}\n"
          f"  python3 tools/release.py verify --published\n"
          f"  git push origin main")


def verify(get):
    """With the code that every Dekko uses."""
    text = get("latest/download/release.json")
    release = updates.read(text, get("latest/download/release.json.sig"))
    archive = get(f"download/v{release['version']}/dekko-{release['version']}.zip")
    if hashlib.sha256(archive).hexdigest() != release["archive"]["sha256"] or len(archive) != release["archive"]["size"]:
        sys.exit("The archive is not the one release.json names.")
    with zipfile.ZipFile(io.BytesIO(archive)) as pack:
        inside = updates.version_in(pack.read(f"dekko-{release['version']}/src/dekko/__init__.py").decode())
    if inside != release["version"]:
        sys.exit(f"The archive holds {inside}, not {release['version']}.")
    print(f"Dekko {release['version']} of {release['date']}: the signature fits, and so does the archive ({release['archive']['size'] // 1024} KB, commit {release['commit'][:12]}).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=("key", "build", "verify"))
    parser.add_argument("--published", action="store_true")
    options = parser.parse_args()
    try:
        if options.what == "verify":
            verify((lambda path: updates.get(path, updates.MOST_ARCHIVE)) if options.published else lambda path: (OUT / path.rpartition("/")[2]).read_bytes())
        else:
            {"key": key, "build": build}[options.what]()
    except (InstallError, OSError) as error:
        sys.exit(str(error))
