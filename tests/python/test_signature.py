"""The proof that a release is Dekko's."""
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import helpers  # noqa: F401  puts the source on the path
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


if __name__ == "__main__":
    unittest.main()
