"""Command-line entry point.

    sf6_tracker                 launch the desktop app
    sf6_tracker serve           run the backend only (development)
    sf6_tracker import-lpp6 P   back up and import an LPP6 folder
"""

from __future__ import annotations

import argparse
import sys


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="sf6_tracker", description="Street Fighter 6 match tracker")
    p.add_argument("--data-dir", help="override the user data directory")
    sub = p.add_subparsers(dest="command")

    sub.add_parser("run", help="launch the desktop app (default)")

    serve = sub.add_parser("serve", help="run the backend API only (development)")
    serve.add_argument("--port", type=int, default=8765)
    serve.add_argument("--no-sync", action="store_true", help="do not start the Buckler sync worker")

    imp = sub.add_parser("import-lpp6", help="back up and import an LPP6 folder")
    imp.add_argument("path", nargs="?", help="LPP6 install folder (default: the lpp6 folder on your Desktop)")

    sub.add_parser("login", help="open the Buckler login window (used by the app)")

    cap = sub.add_parser("capture-buckler", help="(developer) save real Buckler responses for fixtures")
    cap.add_argument("out", nargs="?", default=None)

    oa = sub.add_parser("openapi", help="write the API schema (for frontend type generation)")
    oa.add_argument("out", nargs="?", default="openapi.json")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    from .paths import get_paths

    paths = get_paths(args.data_dir)
    cmd = args.command or "run"

    if cmd == "import-lpp6":
        from .cli import import_lpp6_command

        return import_lpp6_command(paths, args.path)
    if cmd == "login":
        from .buckler.login import run_login_window
        from .logging_setup import setup_logging

        setup_logging(paths)
        return run_login_window(paths)
    if cmd == "capture-buckler":
        from pathlib import Path

        from .buckler.capture import capture

        out = Path(args.out) if args.out else Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "buckler" / "raw"
        return capture(paths, out)
    if cmd == "openapi":
        import json
        import tempfile

        from .paths import DataPaths
        from .server import create_app

        with tempfile.TemporaryDirectory() as tmp:
            app = create_app(DataPaths(__import__("pathlib").Path(tmp)).ensure(), static_dir=None)
            schema = app.openapi()
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(schema, f, indent=1)
        print(f"wrote {args.out}")
        return 0
    if cmd == "serve":
        from .server import serve_dev

        return serve_dev(paths, port=args.port, sync=not args.no_sync)
    from .desktop import run_desktop

    return run_desktop(paths)


if __name__ == "__main__":
    sys.exit(main())
