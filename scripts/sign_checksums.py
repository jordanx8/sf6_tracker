"""Sign release/SHA256SUMS.txt with the release key (release workflow step).

    RELEASE_SIGNING_KEY=<base64 private key> python scripts/sign_checksums.py [release-dir]

Writes SHA256SUMS.txt.sig next to it. Exits non-zero when the key is missing or
invalid, or when it doesn't match the public key built into the app, so a
release can't be published unsigned or signed with the wrong key.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from sf6_tracker import release_key  # noqa: E402
from sf6_tracker.signing import public_from_private, sign, verify  # noqa: E402

ENV = "RELEASE_SIGNING_KEY"


def sign_release(release_dir: Path, private_b64: str | None, public_b64: str = release_key.PUBLIC_KEY) -> Path:
    if not private_b64 or not private_b64.strip():
        raise SystemExit(f"{ENV} is not set; refusing to publish an unsigned release")
    try:
        if public_from_private(private_b64) != public_b64:
            raise SystemExit(f"{ENV} doesn't match the public key in release_key.py")
    except ValueError as e:
        raise SystemExit(f"{ENV} is not a valid key: {e}") from None
    sums = release_dir / "SHA256SUMS.txt"
    if not sums.is_file():
        raise SystemExit(f"{sums} is missing; run scripts/package_release.py first")
    data = sums.read_bytes()
    sig = sign(data, private_b64)
    assert verify(data, sig, public_b64)
    out = release_dir / "SHA256SUMS.txt.sig"
    out.write_bytes(sig)
    return out


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    release_dir = Path(argv[0]) if argv else ROOT / "release"
    out = sign_release(release_dir, os.environ.get(ENV))
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
