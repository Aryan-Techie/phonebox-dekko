"""Makes releases as tools/release.py does, with a key made up for the test. It signs in Python, so that no ssh-keygen is needed."""
import base64
import hashlib
import json

from dekko import signature
from dekko.signature import BASE, ORDER, P, times


class Maker:
    def __init__(self, name="a test"):
        self.seed = hashlib.sha256(name.encode()).digest()
        self.key = public(self.seed)
        self.line = "ssh-ed25519 " + base64.b64encode(text(b"ssh-ed25519") + text(self.key)).decode() + " " + name.replace(" ", "-")

    def sign(self, content, purpose="dekko-release"):
        signed = text(purpose.encode()) + text(b"") + text(b"sha512")
        made = sign(self.seed, b"SSHSIG" + signed + text(hashlib.sha512(content).digest()))
        blob = b"SSHSIG\0\0\0\1" + text(text(b"ssh-ed25519") + text(self.key)) + signed + text(text(b"ssh-ed25519") + text(made))
        lines = base64.encodebytes(blob).decode().replace("\n", "")
        return ("-----BEGIN SSH SIGNATURE-----\n" + "\n".join(lines[i:i + 70] for i in range(0, len(lines), 70)) + "\n-----END SSH SIGNATURE-----\n").encode()

    def publish(self, folder, version, commit="0" * 40, archive=b"nothing", news=None, **other):
        """The files of a release, in a folder that stands for .../releases on GitHub."""
        release = {"name": "dekko", "version": version, "date": "2099-01-01", "commit": commit, "news": news or f"## {version} (2099-01-01)\n\n- Something new",
                   "archive": {"name": f"dekko-{version}.zip", "size": len(archive), "sha256": hashlib.sha256(archive).hexdigest()}, **other}
        content = json.dumps(release).encode()
        for place, files in (("latest/download", {"release.json": content, "release.json.sig": self.sign(content)}), (f"download/v{version}", {f"dekko-{version}.zip": archive})):
            (folder / place).mkdir(parents=True, exist_ok=True)
            for name, data in files.items():
                (folder / place / name).write_bytes(data)
        return release


# ---- Ed25519, the half with the secret: RFC 8032, 5.1.5 and 5.1.6

def text(part):
    return len(part).to_bytes(4, "big") + part


def packed(point):
    x, y, z, _ = point
    x, y = x * pow(z, -1, P) % P, y * pow(z, -1, P) % P
    return (y | (x & 1) << 255).to_bytes(32, "little")


def secret(seed):
    half = hashlib.sha512(seed).digest()
    return int.from_bytes(half[:32], "little") & (1 << 254) - 8 | 1 << 254, half[32:]


def public(seed):
    return packed(times(secret(seed)[0], BASE))


def sign(seed, content):
    number, prefix = secret(seed)
    r = int.from_bytes(hashlib.sha512(prefix + content).digest(), "little") % ORDER
    first = packed(times(r, BASE))
    k = int.from_bytes(hashlib.sha512(first + public(seed) + content).digest(), "little") % ORDER
    made = first + ((r + k * number) % ORDER).to_bytes(32, "little")
    assert signature.fits(public(seed), content, made)
    return made
