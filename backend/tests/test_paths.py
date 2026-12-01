from sf6_tracker.paths import ENV_OVERRIDE, get_paths, default_root


def test_override_creates_dirs(tmp_path, monkeypatch):
    monkeypatch.setenv(ENV_OVERRIDE, str(tmp_path / "d"))
    assert default_root() == tmp_path / "d"
    p = get_paths()
    for d in (p.root, p.backups, p.logs, p.browser_profile):
        assert d.is_dir()
    assert p.db == tmp_path / "d" / "tracker.db"
    assert p.settings.name == "settings.json"


def test_default_under_localappdata(monkeypatch, tmp_path):
    monkeypatch.delenv(ENV_OVERRIDE, raising=False)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    assert default_root() == tmp_path / "sf6_tracker"
