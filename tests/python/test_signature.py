"""The proof that a release is Dekko's."""
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from helpers import ROOT  # first: it puts the source on the path
from releases import Maker, public, sign

from dekko import __version__, signature, updates

# RFC 8032, 7.1: secret key, public key, message, signature
KNOWN = (
    ("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60", "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a", "",
     "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b"),
    ("4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb", "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c", "72",
     "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00"),
    ("c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7", "fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025", "af82",
     "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a"),
)


class Signature(unittest.TestCase):
    def test_the_arithmetic_is_that_of_the_standard(self):
        for seed, key, message, made in KNOWN:
            seed, key, message, made = map(bytes.fromhex, (seed, key, message, made))
            self.assertEqual((public(seed), sign(seed, message)), (key, made))
            self.assertTrue(signature.fits(key, message, made))
            for at in (0, 31, 32, 63):
                self.assertFalse(signature.fits(key, message, made[:at] + bytes([made[at] ^ 1]) + made[at + 1:]))
            self.assertFalse(signature.fits(key, message + b"x", made))
            self.assertFalse(signature.fits(key, message, made[:32] + (int.from_bytes(made[32:], "little") + signature.ORDER).to_bytes(33, "little")[:32]), "the same number written in another way")
        for key, made in ((b"", b""), (b"\xff" * 32, b"\xff" * 64), (b"\2" + bytes(31), bytes(64))):
            self.assertFalse(signature.fits(key, b"", made))

    def test_only_this_key_this_content_and_this_purpose(self):
        ours, other = Maker("ours"), Maker("other")
        made = ours.sign(b"text")
        signature.check(b"text", made, [ours.line], "dekko-release")
        signature.check(b"text", made, ["", "# the next key", other.line, ours.line], "dekko-release")
        half = made.splitlines()
        for content, proof, keys, purpose in (
                (b"texT", made, [ours.line], "dekko-release"), (b"text", made, [other.line], "dekko-release"), (b"text", made, [], "dekko-release"), (b"text", made, [ours.line], "file"),
                (b"text", b"", [ours.line], "dekko-release"), (b"text", b"\xff\xfe", [ours.line], "dekko-release"), (b"text", b"\n".join(half[:2] + half[-1:]), [ours.line], "dekko-release"),
                (b"text", b"\n".join(half[:-1]), [ours.line], "dekko-release"), (b"text", made.replace(b"U1NIU0", b"U1NIU1"), [ours.line], "dekko-release")):
            with self.subTest(proof=proof[:60], purpose=purpose), self.assertRaises(signature.BadSignature):
                signature.check(content, proof, keys, purpose)

    def test_an_old_and_a_new_key_can_both_sign(self):
        old, new, other = Maker("old"), Maker("new"), Maker("other")
        both = old.sign(b"text") + new.sign(b"text")
        for keys in ([old.line], [new.line], [old.line, new.line]):
            signature.check(b"text", both, keys, "dekko-release")
        for content, proof, keys in ((b"text", both, [other.line]), (b"texT", both, [old.line, new.line]), (b"text", old.sign(b"text") + new.sign(b"texT"), [new.line])):
            with self.assertRaises(signature.BadSignature):
                signature.check(content, proof, keys, "dekko-release")

    @unittest.skipUnless(shutil.which("ssh-keygen"), "there is no ssh-keygen here")
    def test_openssh_agrees(self):
        with tempfile.TemporaryDirectory() as folder:
            key, file = Path(folder, "key"), Path(folder, "release.json")
            file.write_bytes(b"{}\r\n")
            subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "", "-f", str(key)], check=True)
            made = subprocess.run(["ssh-keygen", "-q", "-Y", "sign", "-f", str(key), "-n", "dekko-release", str(file)], capture_output=True, text=True)
            if made.returncode:
                self.skipTest("this ssh-keygen is too old to sign: " + made.stderr)
            signature.check(b"{}\r\n", Path(folder, "release.json.sig").read_bytes(), [Path(folder, "key.pub").read_text()], "dekko-release")
            ours = Maker()
            Path(folder, "release.json.sig").write_bytes(ours.sign(b"{}\r\n"))
            Path(folder, "known").write_text("dekko " + ours.line)
            checked = subprocess.run(["ssh-keygen", "-Y", "verify", "-f", str(Path(folder, "known")), "-I", "dekko", "-n", "dekko-release", "-s", str(file) + ".sig"], input=b"{}\r\n", capture_output=True)
            self.assertEqual(checked.returncode, 0, checked.stderr)


class Release(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.maker, self.folder = Maker(), Path(folder.name)
        keys = self.folder / "release.pub"
        keys.write_text(self.maker.line)
        self.addCleanup(setattr, updates, "KEYS", updates.KEYS)
        updates.KEYS = keys

    def read(self, **other):
        content = json.dumps({**self.maker.publish(self.folder, "99.0.0"), **other}).encode()
        return updates.read(content, self.maker.sign(content))

    def test_what_a_release_says(self):
        self.assertEqual(self.read()["version"], "99.0.0")
        for wrong in ({"version": "99.0"}, {"version": "../99.0.0"}, {"commit": "main"}, {"name": "other"}, {"date": "soon"}, {"news": ["x"]}, {"archive": {}}, {"archive": {"size": 1 << 40, "sha256": "0" * 64}}):
            with self.subTest(wrong=wrong), self.assertRaises(updates.UpdateError) as error:
                self.read(**wrong)
            self.assertIn("Nothing was changed", str(error.exception))

    def test_the_key_of_dekko_is_a_key(self):
        lines = Path(updates.__file__).with_name("release.pub").read_text(encoding="ascii").splitlines()
        self.assertTrue(lines)
        for line in lines:
            self.assertRegex(line, r"^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA[\w+/]{44} dekko-release$")

    def test_news(self):
        text = "# Changelog\n\n## 1.2.0 (x)\n\n- B\n\n## 1.1.0 (x)\n\n- A\n"
        self.assertEqual(updates.news_since(text, "1.1.0"), "## 1.2.0 (x)\n\n- B")
        self.assertEqual(updates.news_since(text, "1.2.0"), "")
        self.assertEqual(updates.news_since(text, "0.9"), "")
        self.assertEqual(updates.news({"news": text}), text, "who comes from a version it does not name gets all of it")

    def test_versions_are_numbers(self):
        self.assertLess(updates.number("1.9.0"), updates.number("1.10.0"))
        self.assertEqual(updates.version_in('"""x"""\n\n__version__ = "1.10.0"\n'), "1.10.0")
        self.assertIsNone(updates.version_in(None))
        updates.number(__version__)


class Pictures(unittest.TestCase):
    """What tools/releases.json puts on the pages of the releases."""

    def setUp(self):
        spec = importlib.util.spec_from_file_location("release", ROOT / "tools/release.py")
        self.release = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.release)

    def test_each_is_there_and_beside_its_line(self):
        changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        news = {part.split()[1]: part for part in re.split(r"^(?=## )", changelog, flags=re.M)[1:]}
        for version, pictures in json.loads((ROOT / "tools/releases.json").read_text(encoding="utf-8")).items():
            pictures = [one for one in pictures if "picture" in one]
            for one in pictures:
                self.assertTrue((ROOT / "docs/media" / one["picture"]).exists(), one["picture"])
                self.assertTrue(one["alt"])
            if version not in ("1.8.0", "1.7.0"):      # their pages were written by hand
                page = self.release.with_pictures(news[version], version)
                self.assertEqual(page.count("!["), len(pictures))
                self.assertEqual(self.release.with_pictures(page, version), page, "twice changes nothing")
                self.assertEqual(re.sub(r"\s*!\[[^\]]*\]\([^)]*\)\s*", "\n", page).split(), news[version].split(), "and nothing else is different")
        self.assertEqual(self.release.with_pictures("- A\n", "0.0.1"), "- A\n")

    def test_a_page_has_a_way_in_the_news_the_bugs_and_who_helped(self):
        about = [{"after": "Two", "bug": True}, {"after": "Three", "bug": True, "by": "somebody", "number": 17}, {"after": "One", "picture": "live.webp", "alt": "A light"}]
        text = "- **One is new.** Words\n- **Two went wrong.** Words\n  and more of them\n- **Three too**\n"
        page = self.release.page(text, "1.2.3", "1.2.2", about)
        self.assertEqual(re.findall(r"^## (.*)$", page, re.M), ["Get Dekko 1.2.3", "Improvements", "Bugs fixed"])
        better, bugs = page.split("## Improvements")[1].split("## Bugs fixed")
        self.assertTrue("One is new" in better and "media/live.webp" in better and "Two" not in better)
        self.assertIn("- **Two went wrong.** Words\n  and more of them\n", bugs)
        self.assertIn("- **Three too**, by @somebody in #17\n", bugs)
        for line in ("**Four.** Words.", "**Four.**"):
            self.assertIn(line + " By @somebody in #17\n", self.release.page(f"- {line}\n", "1.2.3", None, [{"after": "Four", "by": "somebody", "number": 17}]))
        for system in ("mac", "windows", "linux"):
            self.assertRegex(page, rf'<a href="https://[^"]+"><img src="https://[^"]+/get-{system}.svg" height="\d+" alt="[^"]+"></a>')
            self.assertTrue((ROOT / f"docs/media/get-{system}.svg").is_file())
        self.assertIn("install.sh | bash", page)
        self.assertIn("install.ps1 | iex", page)
        self.assertIn("compare/v1.2.2...v1.2.3", page)

    def test_a_page_leaves_out_what_there_is_not(self):
        only_bugs = self.release.page("- **A**\n", "1.2.3", "1.2.2", [{"after": "A", "bug": True}])
        self.assertNotIn("Improvements", only_bugs)
        self.assertNotIn("Bugs fixed", self.release.page("- **A**\n", "1.2.3", None, []))
        with self.assertRaises(SystemExit):
            self.release.page("- **A**\n", "1.2.3", None, [{"after": "Nothing like this", "bug": True}])

    def test_words_before_the_first_line_stay_on_top(self):
        page = self.release.page("Some words.\n\n- **A**\n", "1.2.3", None, [])
        self.assertLess(page.index("Some words."), page.index("## Improvements"))


@unittest.skipIf(sys.platform == "win32" or not shutil.which("ssh-keygen"), "releases are not made here")
class Making(unittest.TestCase):
    """tools/release.py, in a repository of its own and with keys made up here."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.place, self.key = self.folder / "dekko", self.folder / "keys/key"
        shutil.copytree(ROOT, self.place, ignore=shutil.ignore_patterns(".git", "node_modules", "build", "media", "site", "__pycache__"))
        subprocess.run(["git", "init", "--quiet", "--bare", str(self.folder / "origin")], check=True)
        self.git("init", "--quiet", "--initial-branch=main")
        self.git("remote", "add", "origin", str(self.folder / "origin"))
        self.key.parent.mkdir()

    def git(self, *words):
        return subprocess.run(["git", "-C", str(self.place), "-c", "user.name=A", "-c", "user.email=a@example.com", *words], check=True, capture_output=True, text=True).stdout.strip()

    def tool(self, *words):
        done = subprocess.run([sys.executable, str(self.place / "tools/release.py"), *words], capture_output=True, text=True, input="",
                              env={**os.environ, "DEKKO_RELEASE_KEY": str(self.key), "DEKKO_RELEASES": f"file://{self.folder}/releases"})
        self.said = done.stdout + done.stderr
        return done.returncode

    def make_key(self, name):
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "x", "-f", str(self.key.with_name(name))], check=True)
        return " ".join(self.key.with_name(name + ".pub").read_text().split()[:2]) + " dekko-release"

    def test_from_a_commit_to_what_people_get(self):
        old = self.make_key("key")
        (self.place / "src/dekko/release.pub").write_text(old + "\n")
        self.assertEqual(self.tool("build"), 1)
        self.assertIn("not committed", self.said)
        self.git("add", "-A")
        self.git("commit", "--quiet", "-m", "one")
        if self.tool("build") and "ssh-keygen" in self.said:
            self.skipTest("this ssh-keygen is too old to sign")
        made, head = self.place / "build/release", self.git("rev-parse", "HEAD")
        self.assertIn(f"git tag v{__version__} {head} ", self.said, "whatever is committed until then")
        self.assertEqual(json.loads((made / "release.json").read_text())["commit"], head)
        self.assertEqual(self.tool("verify"), 0, self.said)
        self.assertEqual([link for link in re.findall(r"\]\(([^)]+)\)", (made / "notes.md").read_text()) if not link.startswith("https://")], [])

        for where in ("latest/download", f"download/v{__version__}"):
            shutil.copytree(made, self.folder / "releases" / where)
        self.git("commit", "--quiet", "--allow-empty", "-m", "two")
        self.git("tag", f"v{__version__}")
        self.git("push", "--quiet", "origin", f"v{__version__}")
        self.assertEqual(self.tool("verify", "--published"), 1)
        self.assertIn("is not on the commit that was signed", self.said)
        self.git("tag", "--force", "--annotate", "-m", "x", f"v{__version__}", head)
        self.git("push", "--quiet", "--force", "origin", f"v{__version__}")
        self.assertEqual(self.tool("verify", "--published"), 0, self.said)

        new = self.make_key("key-2")      # and later with another key beside it
        (self.place / "src/dekko/release.pub").write_text(f"{old}\n{new}\n")
        self.git("commit", "--quiet", "-am", "three")
        self.assertEqual(self.tool("build"), 0, self.said)
        content, proof = ((made / name).read_bytes() for name in ("release.json", "release.json.sig"))
        for known in (old, new):
            signature.check(content, proof, [known], "dekko-release")
        (self.folder / "known").write_text("dekko " + old)
        checked = subprocess.run(["ssh-keygen", "-Y", "verify", "-f", str(self.folder / "known"), "-I", "dekko", "-n", "dekko-release", "-s", str(made / "release.json.sig")], input=content, capture_output=True)
        self.assertEqual(checked.returncode, 0, "OpenSSH looks at the first signature, which is the oldest key's")


if __name__ == "__main__":
    unittest.main()
