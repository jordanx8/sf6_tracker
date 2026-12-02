"""Ed25519 signatures for release checksum files (app-self-update, design D1).

Keys are stored as base64 of the raw 32-byte key: the private key only in the
GitHub secret RELEASE_SIGNING_KEY, the public key in ``release_key.py``.
"""

from __future__ import annotations

import base64
import binascii

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

_RAW = serialization.Encoding.Raw


def generate_keypair() -> tuple[str, str]:
    """(private_b64, public_b64) for a new Ed25519 key."""
    key = Ed25519PrivateKey.generate()
    private = key.private_bytes(_RAW, serialization.PrivateFormat.Raw, serialization.NoEncryption())
    public = key.public_key().public_bytes(_RAW, serialization.PublicFormat.Raw)
    return base64.b64encode(private).decode(), base64.b64encode(public).decode()


def public_from_private(private_b64: str) -> str:
    key = Ed25519PrivateKey.from_private_bytes(_decode(private_b64))
    return base64.b64encode(key.public_key().public_bytes(_RAW, serialization.PublicFormat.Raw)).decode()


def sign(data: bytes, private_b64: str) -> bytes:
    """Signature of ``data`` as base64 text (the .sig file's content)."""
    key = Ed25519PrivateKey.from_private_bytes(_decode(private_b64))
    return base64.b64encode(key.sign(data)) + b"\n"


def verify(data: bytes, signature: bytes, public_b64: str) -> bool:
    """True only for a valid signature of ``data`` by the given public key. Never raises."""
    try:
        key = Ed25519PublicKey.from_public_bytes(_decode(public_b64))
        key.verify(_decode(signature.decode("ascii").strip()), data)
        return True
    except (InvalidSignature, ValueError, UnicodeDecodeError):
        return False


def _decode(text: str) -> bytes:
    try:
        return base64.b64decode(text.strip(), validate=True)
    except (binascii.Error, ValueError) as e:
        raise ValueError("not valid base64") from e
