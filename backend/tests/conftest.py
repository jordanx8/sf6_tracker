import pytest

from sf6_tracker.paths import ENV_OVERRIDE


@pytest.fixture(autouse=True)
def _isolated_data_dir(tmp_path, monkeypatch):
    """Never let a test touch the real %LOCALAPPDATA% data."""
    monkeypatch.setenv(ENV_OVERRIDE, str(tmp_path / "appdata"))
