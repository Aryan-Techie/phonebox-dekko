"""Checks a signature that `ssh-keygen -Y sign` made with an Ed25519 key.

Python's own library cannot, and not every computer has an ssh-keygen that can. Checking a signature needs no secret, so plain
arithmetic is safe here. It follows RFC 8032, section 5.1.7, and OpenSSH's PROTOCOL.sshsig. Anyone can do the same check with
`ssh-keygen -Y verify`: docs/UPDATING.md says how.
"""
import base64
import binascii
import hashlib
import re

P = 2**255 - 19
ORDER = 2**252 + 27742317777372353535851937790883648493
D = -121665 * pow(121666, -1, P) % P
ROOT_OF_MINUS_ONE = pow(2, (P - 1) // 4, P)


BLOCK = re.compile(b"-----BEGIN SSH SIGNATURE-----(.*?)-----END SSH SIGNATURE-----", re.S)


class BadSignature(Exception):
    """It is not from one of these keys, or not for this content."""


def check(content, signature, keys, purpose):
    """Returns if `signature` is one of `keys`' for these bytes, made for this purpose. Raises BadSignature if not. `keys` are
    lines as in a .pub file. There may be several signatures, one after the other: one that fits is enough, so that a release can
    be signed with an old key and with a new one."""
    problem = "no signature"
    for one in BLOCK.findall(signature)[:9]:
        try:
            return _check(content, one, keys, purpose)
        except BadSignature as error:
            problem = error
    raise BadSignature(str(problem))


def _check(content, one, keys, purpose):
    try:
        blob = base64.b64decode(b"".join(one.split()), validate=True)
        if blob[:10] != b"SSHSIG\0\0\0\1":
            raise ValueError("another format")
        key, signed_for, reserved, kind, made = _texts(blob[10:], 5)
        algorithm, numbers = _texts(made, 2)
        known = {base64.b64decode(line.split()[1], validate=True) for line in keys if line.startswith("ssh-ed25519 ")}
        if key not in known or signed_for != purpose.encode() or algorithm != b"ssh-ed25519" or kind not in (b"sha512", b"sha256"):
            raise ValueError("another key or purpose")
        signed = b"SSHSIG" + b"".join(len(part).to_bytes(4, "big") + part for part in (signed_for, reserved, kind, hashlib.new(kind.decode(), content).digest()))
        if not fits(_texts(key, 2)[1], signed, numbers):
            raise ValueError("other content")
    except (ValueError, IndexError, binascii.Error) as error:
        raise BadSignature(str(error)) from None


def _texts(blob, count):
    """OpenSSH writes the length of each part in front of it. Nothing may be left over."""
    found = []
    for _ in range(count):
        size = int.from_bytes(blob[:4], "big")
        if len(blob) < 4 + size:
            raise ValueError("cut off")
        found.append(blob[4:4 + size])
        blob = blob[4 + size:]
    if blob:
        raise ValueError("something more")
    return found


# ---- Ed25519. A point is (X, Y, Z, T) with x = X/Z, y = Y/Z and xy = T/Z

def fits(key, content, signature):
    """RFC 8032: S·B = R + k·A."""
    if len(key) != 32 or len(signature) != 64:
        return False
    a, r, s = _point(key), _point(signature[:32]), int.from_bytes(signature[32:], "little")
    if a is None or r is None or s >= ORDER:
        return False
    k = int.from_bytes(hashlib.sha512(signature[:32] + key + content).digest(), "little") % ORDER
    left, right = times(s, BASE), _add(r, times(k, a))
    return (left[0] * right[2] - right[0] * left[2]) % P == 0 and (left[1] * right[2] - right[1] * left[2]) % P == 0


def _point(data):
    number = int.from_bytes(data, "little")
    y, odd = number & (1 << 255) - 1, number >> 255
    if y >= P:
        return None
    square = (y * y - 1) * pow(D * y * y + 1, -1, P) % P
    x = pow(square, (P + 3) // 8, P)
    if (x * x - square) % P:
        x = x * ROOT_OF_MINUS_ONE % P
    if (x * x - square) % P or (x == 0 and odd):
        return None
    if x & 1 != odd:
        x = P - x
    return x, y, 1, x * y % P


def _add(one, other):
    a, b = (one[1] - one[0]) * (other[1] - other[0]) % P, (one[1] + one[0]) * (other[1] + other[0]) % P
    c, d = 2 * one[3] * other[3] * D % P, 2 * one[2] * other[2] % P
    e, f, g, h = b - a, d - c, d + c, b + a
    return e * f % P, g * h % P, f * g % P, e * h % P


def times(number, point):
    found = (0, 1, 1, 0)
    while number:
        if number & 1:
            found = _add(found, point)
        point, number = _add(point, point), number >> 1
    return found


BASE = _point((4 * pow(5, -1, P) % P).to_bytes(32, "little"))
