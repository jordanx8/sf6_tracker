"""PyInstaller entry point for sf6_tracker.exe."""

import multiprocessing
import sys

from sf6_tracker.__main__ import main

if __name__ == "__main__":
    multiprocessing.freeze_support()
    sys.exit(main())
