"""Command-line commands."""

from __future__ import annotations

import sys

from .db import open_store
from .lpp6_import import Lpp6ImportError, run_import
from .paths import DataPaths, default_lpp6_dir


def import_lpp6_command(paths: DataPaths, source: str | None) -> int:
    src = source or default_lpp6_dir()
    if src is None:
        print("No LPP6 folder given and none found on the Desktop. Pass its path.", file=sys.stderr)
        return 2
    print(f"Importing LPP6 data from {src}")
    print(f"Data directory: {paths.root}")
    conn = open_store(paths.db)
    try:
        summary = run_import(conn, src, paths.backups)
    except Lpp6ImportError as e:
        print(f"Import failed: {e}", file=sys.stderr)
        return 1
    finally:
        conn.close()
    print(summary.describe())
    return 0
