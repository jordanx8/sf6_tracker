from fastapi.testclient import TestClient

from sf6_tracker import regional
from sf6_tracker.paths import get_paths
from sf6_tracker.server import create_app


def fmt(**raw):
    return regional.time_format(reader=lambda: raw)


def test_us_12_hour():
    f = fmt(LocaleName="en-US", sShortTime="h:mm tt", sTimeFormat="h:mm:ss tt", sShortDate="M/d/yyyy",
            iTime="0", s1159="AM", s2359="PM")
    assert f == {"locale": "en-US", "short_time": "h:mm tt", "long_time": "h:mm:ss tt",
                 "short_date": "M/d/yyyy", "am": "AM", "pm": "PM", "hour12": True}


def test_english_with_24_hour_override():
    f = fmt(LocaleName="en-US", sShortTime="HH:mm", sShortDate="M/d/yyyy", iTime="0")
    assert f["hour12"] is False  # the pattern wins over a stale iTime


def test_day_first_dates():
    f = fmt(LocaleName="en-GB", sShortTime="HH:mm", sShortDate="dd/MM/yyyy", iTime="1")
    assert f["short_date"] == "dd/MM/yyyy" and f["hour12"] is False and f["locale"] == "en-GB"


def test_itime_used_without_a_pattern():
    assert fmt(iTime="1")["hour12"] is False
    assert fmt(iTime="0")["hour12"] is True


def test_missing_values_fall_back_to_defaults():
    f = fmt()
    assert f["hour12"] is None and f["locale"] is None and f["short_date"] is None


def test_unreadable_registry():
    def broken():
        raise OSError("no access")
    f = regional.time_format(reader=broken)
    assert f["hour12"] is None and f["short_time"] is None


def test_meta_exposes_time_format(tmp_path):
    tf = fmt(LocaleName="en-GB", sShortTime="HH:mm", sShortDate="dd/MM/yyyy")
    app = create_app(get_paths(tmp_path / "d"), static_dir=None, time_format=tf)
    with TestClient(app) as c:
        assert c.get("/api/meta").json()["time_format"] == tf
