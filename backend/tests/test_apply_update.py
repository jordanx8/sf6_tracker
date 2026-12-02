"""In-app updates: folder swap, relaunch, rollback and hand-off (design D4, D5)."""

import subprocess
import sys
from pathlib import Path

import pytest

from sf6_tracker import __version__, apply_update, desktop, selfupdate
from sf6_tracker.__main__ import build_parser
from sf6_tracker.paths import get_paths

PY = sys.executable


def make_app(folder: Path, marker: str) -> Path:
    (folder / "_internal").mkdir(parents=True)
    (folder / "sf6_tracker.exe").write_text(marker)
    (folder / "_internal" / "lib.dll").write_text(marker)
    return folder


@pytest.fixture
def layout(tmp_path):
    target = make_app(tmp_path / "install" / "sf6_tracker", "old")
    staged = make_app(tmp_path / "data" / "updates" / "v9.0.0" / "staged" / "sf6_tracker", "new")
    return target, staged, get_paths(tmp_path / "data")


class FakeProc:
    def __init__(self, code=None):
        self.code, self.pid = code, 4242

    def wait(self, timeout=None):
        if self.code is None:
            raise subprocess.TimeoutExpired("x", timeout)
        return self.code


def recorder(results):
    """A launcher that records commands and returns queued fake processes."""
    calls = []

    def launch(cmd):
        calls.append(cmd)
        return results.pop(0) if results else FakeProc()
    return launch, calls


# ------------------------------------------------------------ 3.1 swap

def test_swap_copies_then_renames(layout):
    target, staged, _ = layout
    backup = apply_update.swap(target, staged, "0.4.0")
    assert backup.name == "sf6_tracker.old-v0.4.0"
    assert (target / "sf6_tracker.exe").read_text() == "new"
    assert (target / "_internal" / "lib.dll").read_text() == "new"
    assert (backup / "sf6_tracker.exe").read_text() == "old"
    assert staged.is_dir()  # copied, not moved: apply-update runs from it
    assert not target.with_name("sf6_tracker.new").exists()


def test_swap_replaces_leftovers(layout):
    target, staged, _ = layout
    make_app(target.with_name("sf6_tracker.new"), "stale")
    make_app(target.with_name("sf6_tracker.old-v0.4.0"), "stale")
    backup = apply_update.swap(target, staged, "0.4.0")
    assert (backup / "sf6_tracker.exe").read_text() == "old"
    assert (target / "sf6_tracker.exe").read_text() == "new"


def test_swap_failing_part_way_restores_old_folder(layout, monkeypatch):
    target, staged, _ = layout
    real = apply_update._rename

    def flaky(src, dst, retry=0):
        if src.name == "sf6_tracker.new":
            raise PermissionError("Access is denied")
        return real(src, dst, retry)
    monkeypatch.setattr(apply_update, "_rename", flaky)
    with pytest.raises(apply_update.SwapError, match="new version in place"):
        apply_update.swap(target, staged, "0.4.0", retry=0)
    assert (target / "sf6_tracker.exe").read_text() == "old"
    assert not target.with_name("sf6_tracker.new").exists()
    assert not target.with_name("sf6_tracker.old-v0.4.0").exists()


def test_swap_failing_to_move_old_aside_leaves_it(layout, monkeypatch):
    target, staged, _ = layout
    monkeypatch.setattr(apply_update, "_rename", lambda s, d, r=0: (_ for _ in ()).throw(PermissionError("busy")))
    with pytest.raises(apply_update.SwapError, match="old version aside"):
        apply_update.swap(target, staged, "0.4.0", retry=0)
    assert (target / "sf6_tracker.exe").read_text() == "old"
    assert not target.with_name("sf6_tracker.new").exists()


def test_rename_retries_while_locked(tmp_path, monkeypatch):
    src, dst = tmp_path / "a", tmp_path / "b"
    src.mkdir()
    real, fails = apply_update.os.rename, [1, 1]

    def sometimes(a, b):
        if fails:
            fails.pop()
            raise PermissionError("in use")
        return real(a, b)
    monkeypatch.setattr(apply_update.os, "rename", sometimes)
    apply_update._rename(src, dst, retry=5)
    assert dst.is_dir()


def test_apply_update_relaunches_new_version(layout):
    target, staged, paths = layout
    launch, calls = recorder([FakeProc(None)])
    code = apply_update.apply_update(paths, target, 1, "0.4.0", "9.0.0", staged,
                                     launcher=launch, wait=lambda p, t: True, watch_sec=0.1)
    assert code == 0
    assert calls == [[str(target / "sf6_tracker.exe"), "--data-dir", str(paths.root), "--after-update", "0.4.0"]]
    assert (target / "sf6_tracker.exe").read_text() == "new"
    assert target.with_name("sf6_tracker.old-v0.4.0").is_dir()  # removed by the new app once its UI loads


def test_apply_update_when_old_app_does_not_exit(layout):
    target, staged, paths = layout
    launch, calls = recorder([])
    code = apply_update.apply_update(paths, target, 1, "0.4.0", "9.0.0", staged,
                                     launcher=launch, wait=lambda p, t: False)
    assert code == 1 and calls == []
    assert (target / "sf6_tracker.exe").read_text() == "old"
    assert selfupdate.read_last_update(paths)["ok"] is False


def test_apply_update_swap_failure_relaunches_old(layout, monkeypatch):
    target, staged, paths = layout
    monkeypatch.setattr(apply_update.shutil, "copytree", lambda *a, **k: (_ for _ in ()).throw(OSError("disk full")))
    launch, calls = recorder([])
    code = apply_update.apply_update(paths, target, 1, "0.4.0", "9.0.0", staged,
                                     launcher=launch, wait=lambda p, t: True)
    assert code == 1
    assert calls == [[str(target / "sf6_tracker.exe"), "--data-dir", str(paths.root)]]
    assert (target / "sf6_tracker.exe").read_text() == "old"
    last = selfupdate.read_last_update(paths)
    assert last["ok"] is False and "disk full" in last["detail"]


# ------------------------------------------------------------ 3.2 rollback

def test_rollback_when_new_exe_exits_with_error(layout):
    """The "new exe" is a real process that exits 1 straight away."""
    target, staged, paths = layout
    calls = []

    def launch(cmd):
        calls.append(cmd)
        if "--after-update" in cmd:
            return subprocess.Popen([PY, "-c", "import sys; sys.exit(1)"])
        return FakeProc(None)
    code = apply_update.apply_update(paths, target, 1, "0.4.0", "9.0.0", staged,
                                     launcher=launch, wait=lambda p, t: True, watch_sec=20, retry=2)
    assert code == 1
    assert (target / "sf6_tracker.exe").read_text() == "old"
    assert (target / "_internal" / "lib.dll").read_text() == "old"
    assert not target.with_name("sf6_tracker.old-v0.4.0").exists()
    assert not target.with_name("sf6_tracker.failed-v9.0.0").exists()
    assert calls[-1] == [str(target / "sf6_tracker.exe"), "--data-dir", str(paths.root)]
    last = selfupdate.read_last_update(paths)
    assert (last["ok"], last["from"], last["to"]) == (False, "0.4.0", "9.0.0")
    assert "code 1" in last["detail"]
    notice = selfupdate.take_failed_notice(paths)
    assert notice["to"] == "9.0.0" and selfupdate.take_failed_notice(paths) is None


def test_no_rollback_after_clean_exit_or_recorded_success(layout):
    target, staged, paths = layout
    launch, _ = recorder([FakeProc(0)])
    assert apply_update.apply_update(paths, target, 1, "0.4.0", "9.0.0", staged,
                                     launcher=launch, wait=lambda p, t: True) == 0
    assert (target / "sf6_tracker.exe").read_text() == "new"

    # The new version loaded its UI (recorded success), then the user closed it with an error code.
    target2, staged2 = make_app(layout[0].parent / "b" / "sf6_tracker", "old"), staged
    selfupdate.record_last_update(paths, "0.4.0", "9.0.0", True)
    launch, _ = recorder([FakeProc(3)])
    assert apply_update.apply_update(paths, target2, 1, "0.4.0", "9.0.0", staged2,
                                     launcher=launch, wait=lambda p, t: True) == 0
    assert (target2 / "sf6_tracker.exe").read_text() == "new"


# ------------------------------------------------------------ processes

def test_wait_for_pid():
    quick = subprocess.Popen([PY, "-c", "pass"])
    assert apply_update.wait_for_pid(quick.pid, 10)
    slow = subprocess.Popen([PY, "-c", "import time; time.sleep(30)"])
    try:
        assert not apply_update.wait_for_pid(slow.pid, 0.2)
    finally:
        slow.kill()
        slow.wait()


def test_launch_resets_pyinstaller_environment(tmp_path):
    out = tmp_path / "env.txt"
    script = tmp_path / "child.py"
    script.write_text(f"import os; open({str(out)!r}, 'w').write(os.environ.get('PYINSTALLER_RESET_ENVIRONMENT', ''))")
    proc = apply_update.launch([PY, str(script)])
    proc.wait(20)
    assert out.read_text() == "1"


# ------------------------------------------------------------ 3.3 / 3.4 hand-off and startup

def test_handoff_command(tmp_path, monkeypatch):
    paths = get_paths(tmp_path / "data")
    target = tmp_path / "install" / "sf6_tracker"
    monkeypatch.setattr(selfupdate, "install_dir", lambda: target)
    staged = paths.root / "updates" / "v9.0.0" / "staged" / "sf6_tracker" / "sf6_tracker.exe"
    seen = []
    cmd = desktop.hand_off(paths, staged, "9.0.0", launcher=seen.append, pid=777)
    assert seen == [cmd]
    assert cmd == [str(staged), "--data-dir", str(paths.root), "apply-update", "--target", str(target),
                   "--pid", "777", "--from", __version__, "--to", "9.0.0"]
    args = build_parser().parse_args(cmd[1:])
    assert (args.command, args.target, args.pid, args.from_version, args.to_version) == \
        ("apply-update", str(target), 777, __version__, "9.0.0")


def test_handoff_refused_in_dev_checkout(tmp_path, monkeypatch):
    monkeypatch.setattr(selfupdate, "install_dir", lambda: None)
    with pytest.raises(RuntimeError):
        desktop.hand_off(get_paths(tmp_path / "d"), tmp_path / "x.exe", "9.0.0", launcher=lambda c: None)


def test_relaunch_args_parse():
    args = build_parser().parse_args(["--data-dir", "D", "--after-update", "0.4.0"])
    assert args.after_update == "0.4.0" and args.command is None and args.data_dir == "D"


def test_startup_cleanup_keeps_running_version_right_after_update(tmp_path):
    paths = get_paths(tmp_path / "d")
    upd = paths.root / "updates"
    for v in ("0.0.1", __version__, "99.0.0"):
        (upd / f"v{v}" / "staged").mkdir(parents=True)
    desktop.startup_cleanup(paths, after_update="0.0.1")
    assert {d.name for d in upd.iterdir()} == {f"v{__version__}", "v99.0.0"}
    desktop.startup_cleanup(paths, after_update=None)
    assert {d.name for d in upd.iterdir()} == {"v99.0.0"}
