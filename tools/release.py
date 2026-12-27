#!/usr/bin/env python3
"""Makes the files of a release and signs them. It publishes nothing: at the end it says what to type for that.

  python3 tools/release.py key       once: makes the key that signs, and writes its public half to src/dekko/release.pub.
                                     Again, for a next one: from then on both sign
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


def signers():
    """The keys, the oldest first."""
    return sorted(path for path in KEY.parent.glob(KEY.name + "*") if re.fullmatch(re.escape(KEY.name) + r"(-\d+)?", path.name))


def key():
    old = signers()
    new = KEY.with_name(f"{KEY.name}-{len(old) + 1}") if old else KEY
    if old and input(f"{old[-1]} is there already. Make another one that signs beside it? [y/N] ").strip().lower() not in ("y", "yes"):
        return
    KEY.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-C", updates.PURPOSE, "-f", str(new)], check=True)      # asks for a passphrase
    kind, value = new.with_name(new.name + ".pub").read_text(encoding="ascii").split()[:2]
    before = updates.KEYS.read_text(encoding="ascii") if old else ""
    updates.KEYS.write_text(f"{before}{kind} {value} {updates.PURPOSE}\n", encoding="ascii")
    print(f"Made {new}. Keep a copy where this computer cannot lose it: without it nobody's Dekko takes an update from you, and all have to be installed anew.\n"
          f"Its public half is in {updates.KEYS.relative_to(ROOT)}. Commit that.")


def with_pictures(text, version):
    """What the release's page says, with the pictures of tools/releases.json. The changelog has none: people read it in a terminal."""
    for one in json.loads((ROOT / "tools/releases.json").read_text(encoding="utf-8")).get(version, []):
        shown = f"![{one['alt']}](https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/{one.get('at', 'v' + version)}/docs/media/{one['picture']})"
        lines = text.split("\n")
        if "/" + one["picture"] in text:
            continue
        if "after" in one:
            at = next((n for n, line in enumerate(lines) if line.lstrip("-* ").startswith(one["after"])), None)
            if at is None:
                sys.exit(f"tools/releases.json: nothing in the news of {version} begins with \u201c{one['after']}\u201d.")
            lines[at + 1:at + 1] = ["", "  " + shown, ""] if lines[at].startswith("- ") else ["", shown]
        else:
            lines[:0] = [shown, ""]
        text = re.sub(r"\n{3,}", "\n\n", "\n".join(lines))
    return text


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
    proof = OUT / "release.json.sig"
    signatures = []
    for one in signers() or sys.exit(f"There is no {KEY}. docs/RELEASING.md says how to make it."):
        subprocess.run(["ssh-keygen", "-q", "-Y", "sign", "-f", str(one), "-n", updates.PURPOSE, str(OUT / "release.json")], check=True)
        signatures.append(proof.read_bytes())
        proof.unlink()
    proof.write_bytes(b"".join(signatures))
    verify(lambda path: (OUT / path.rpartition("/")[2]).read_bytes())
    notes = re.sub(r"\]\((?!https?:|#)", f"](https://github.com/Aryan-Techie/phonebox-dekko/blob/v{__version__}/", re.sub(r"\A## .*\n+", "", parts[0]).strip())
    page = with_pictures(notes, __version__)      # on a release's page a link to a file of the repository leads nowhere
    (OUT / "notes.md").write_text(page.strip() + "\n", encoding="utf-8")
    if "![" not in page:
        print("The release's page has no picture. If there is something to see, add it to tools/releases.json.")
    print(f"\nNothing is published. When it should be, in this order (docs/RELEASING.md says why):\n"
          f"  git tag v{__version__} {release['commit']} && git push origin v{__version__}\n"
          f"  gh release create v{__version__} --verify-tag --title 'Dekko {__version__}' --notes-file build/release/notes.md {' '.join(f'build/release/{name}' for name in FILES)}\n"
          f"  python3 tools/release.py verify --published\n"
          f"  git push origin main")


def verify(get, published=False):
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
    if published:
        tags = git("ls-remote", "origin", f"refs/tags/v{release['version']}", f"refs/tags/v{release['version']}^{{}}").split()[::2]
        if not tags or tags[-1] != release["commit"]:
            sys.exit(f"The tag v{release['version']} on GitHub is not on the commit that was signed, {release['commit']}.")
    print(f"Dekko {release['version']} of {release['date']}: the signature fits, and so does the archive ({release['archive']['size'] // 1024} KB, commit {release['commit'][:12]}).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=("key", "build", "verify"))
    parser.add_argument("--published", action="store_true")
    options = parser.parse_args()
    try:
        if options.what == "verify":
            verify((lambda path: updates.get(path, updates.MOST_ARCHIVE)) if options.published else lambda path: (OUT / path.rpartition("/")[2]).read_bytes(), options.published)
        else:
            {"key": key, "build": build}[options.what]()
    except (InstallError, OSError) as error:
        sys.exit(str(error))
