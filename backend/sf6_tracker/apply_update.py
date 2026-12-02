"""Swap in a staged release, relaunch it, and roll back if it doesn't start (design D4, D5).

Runs as ``sf6_tracker apply-update`` from the *staged* build
(``updates/vX.Y.Z/staged/sf6_tracker/sf6_tracker.exe``), started by the old app
just before it exits:

1. wait for the old app's process to exit
2. copy the staged build to ``<target>.new`` (the staged folder can't be
   renamed while this process runs from it)
3. rename ``<target>`` to ``<target>.old-vFROM``, then ``<target>.new`` to ``<target>``
   (restoring the old folder if the second rename fails)
4. start ``<target>/sf6_tracker.exe --after-update FROM``
5. watch it for 30 s: if it exits with an error before it has recorded success,
   put the old folder back, start the old version and record the failure.

The user's data folder is never touched; only ``updates/last_update.json`` is written.
"""

from __future__ import annotations

import logging
import os
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path

from . import selfupdate
from .paths import DataPaths

log = logging.getLogger("sf6_tracker.apply_update")

PID_TIMEOUT_SEC = 60
WATCH_SEC = 30
RENAME_RETRY_SEC = 10
LOG_FILE = "update.log"
DETACHED_PROCESS = 0x00000008
CREATE_NEW_PROCESS_GROUP = 0x00000200


class SwapError(Exception):
    pass


# ----------------------------------------------------------------------------- processes


def wait_for_pid(pid: int, timeout: float = PID_TIMEOUT_SEC) -> bool:
    """True once process ``pid`` has exited (or doesn't exist); False on timeout."""
    if sys.platform == "win32":
        import ctypes

        SYNCHRONIZE, WAIT_OBJECT_0 = 0x00100000, 0
        k32 = ctypes.windll.kernel32
        handle = k32.OpenProcess(SYNCHRONIZE, False, pid)
        if not handle:
            return True
        try:
            return k32.WaitForSingleObject(handle, int(timeout * 1000)) == WAIT_OBJECT_0
        finally:
            k32.CloseHandle(handle)
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            os.kill(pid, 0)
        except OSError:
            return True
        time.sleep(0.1)
    return False


def launch(cmd: list[str]) -> subprocess.Popen:
    """Start a detached process. Reset PyInstaller's environment so the child
    unpacks/loads its own runtime instead of inheriting ours."""
    env = dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
    flags = DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP if sys.platform == "win32" else 0
    return subprocess.Popen(cmd, env=env, creationflags=flags, close_fds=True, cwd=str(Path(cmd[0]).parent),
                            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def handoff_command(staged_exe: Path, target: Path, pid: int, from_version: str, to_version: str,
                    data_dir: Path) -> list[str]:
    """Command line the running app uses to hand off to the staged build (design D4 step 1)."""
    return [str(staged_exe), "--data-dir", str(data_dir), "apply-update", "--target", str(target),
            "--pid", str(pid), "--from", from_version, "--to", to_version]


def relaunch_command(target: Path, data_dir: Path, after_update: str | None = None) -> list[str]:
    cmd = [str(target / selfupdate.EXE_NAME), "--data-dir", str(data_dir)]
    return cmd + ["--after-update", after_update] if after_update else cmd


# ----------------------------------------------------------------------------- folders


def _rename(src: Path, dst: Path, retry: float = RENAME_RETRY_SEC) -> None:
    """Rename, retrying briefly: Windows can hold a just-exited exe's files for a moment."""
    if dst.exists():
        raise FileExistsError(str(dst))
    deadline = time.monotonic() + retry
    while True:
        try:
            os.rename(src, dst)
            return
        except OSError:
            if time.monotonic() >= deadline:
                raise
            time.sleep(0.25)


def backup_dir(target: Path, from_version: str) -> Path:
    return target.with_name(f"{target.name}.old-v{from_version}")


def swap(target: Path, staged: Path, from_version: str, *, retry: float = RENAME_RETRY_SEC) -> Path:
    """Replace ``target`` with a copy of ``staged``; returns the backup folder.

    On failure the original ``target`` is back in place and SwapError is raised.
    """
    new = target.with_name(target.name + ".new")
    backup = backup_dir(target, from_version)
    for leftover in (new, backup):
        if leftover.exists():
            shutil.rmtree(leftover)
    try:
        shutil.copytree(staged, new)
    except OSError as e:
        shutil.rmtree(new, ignore_errors=True)
        raise SwapError(f"Couldn't copy the new version ({e})") from e
    try:
        _rename(target, backup, retry)
    except OSError as e:
        shutil.rmtree(new, ignore_errors=True)
        raise SwapError(f"Couldn't move the old version aside ({e})") from e
    try:
        _rename(new, target, retry)
    except OSError as e:
        _rename(backup, target, retry)
        shutil.rmtree(new, ignore_errors=True)
        raise SwapError(f"Couldn't put the new version in place ({e})") from e
    return backup


def rollback(target: Path, backup: Path, to_version: str, *, retry: float = RENAME_RETRY_SEC) -> None:
    """Put the old version back after a failed start."""
    failed = target.with_name(f"{target.name}.failed-v{to_version}")
    if failed.exists():
        shutil.rmtree(failed, ignore_errors=True)
    _rename(target, failed, retry)
    _rename(backup, target, retry)
    shutil.rmtree(failed, ignore_errors=True)


def _succeeded(paths: DataPaths, to_version: str) -> bool:
    last = selfupdate.read_last_update(paths)
    return bool(last and last.get("ok") and last.get("to") == to_version)


# ----------------------------------------------------------------------------- command


def apply_update(paths: DataPaths, target: Path, pid: int, from_version: str, to_version: str,
                 staged: Path | None = None, *, launcher: Callable[[list[str]], subprocess.Popen] = launch,
                 wait: Callable[[int, float], bool] = wait_for_pid, watch_sec: float = WATCH_SEC,
                 retry: float = RENAME_RETRY_SEC) -> int:
    staged = staged or Path(sys.executable).resolve().parent
    target = Path(target)
    log.info("Updating %s from v%s to v%s (staged at %s)", target, from_version, to_version, staged)

    if not wait(pid, PID_TIMEOUT_SEC):
        log.error("The running app (pid %s) didn't exit; update not applied", pid)
        selfupdate.record_last_update(paths, from_version, to_version, False, "The app didn't close")
        return 1

    try:
        backup = swap(target, staged, from_version, retry=retry)
    except SwapError as e:
        log.error("Swap failed: %s", e)
        selfupdate.record_last_update(paths, from_version, to_version, False, str(e))
        launcher(relaunch_command(target, paths.root))
        return 1

    proc = launcher(relaunch_command(target, paths.root, after_update=from_version))
    log.info("Started v%s (pid %s); watching for %ss", to_version, proc.pid, watch_sec)
    try:
        code = proc.wait(timeout=watch_sec)
    except subprocess.TimeoutExpired:
        log.info("v%s is running", to_version)
        return 0
    if code == 0 or _succeeded(paths, to_version):
        log.info("v%s exited with code %s after starting", to_version, code)
        return 0

    log.error("v%s exited with code %s before it started; restoring v%s", to_version, code, from_version)
    try:
        rollback(target, backup, to_version, retry=retry)
    except OSError as e:
        log.error("Rollback failed: %s", e)
        selfupdate.record_last_update(paths, from_version, to_version, False,
                                      f"The new version didn't start and the old one couldn't be restored ({e})")
        return 1
    selfupdate.record_last_update(paths, from_version, to_version, False,
                                  f"The new version exited with code {code}")
    launcher(relaunch_command(target, paths.root))
    return 1


def setup_update_log(paths: DataPaths) -> None:
    """A separate log file: the relaunched app writes app.log while this process still runs."""
    from .logging_setup import RedactingFormatter

    handler = logging.FileHandler(paths.logs / LOG_FILE, encoding="utf-8")
    handler.setFormatter(RedactingFormatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    root.addHandler(handler)


def main(paths: DataPaths, args) -> int:
    setup_update_log(paths)
    try:
        return apply_update(paths, Path(args.target), args.pid, args.from_version, args.to_version,
                            Path(args.staged) if args.staged else None)
    except Exception:
        log.exception("apply-update crashed")
        return 1
