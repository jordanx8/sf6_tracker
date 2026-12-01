import os
import sys

import pytest

from sf6_tracker import desktop


def test_simulated_missing_webview2(monkeypatch):
    monkeypatch.setenv(desktop.SIMULATE_NO_WEBVIEW2, "1")
    shown = []
    opened = []
    monkeypatch.setattr(desktop, "message_box", lambda text, **kw: shown.append(text) or True)
    monkeypatch.setattr(desktop.webbrowser, "open", opened.append)
    assert desktop.require_webview2() is False
    assert "WebView2" in shown[0]
    assert opened == [desktop.WEBVIEW2_URL]


@pytest.mark.skipif(sys.platform != "win32" or bool(os.environ.get("CI")), reason="checks this PC's WebView2 install")
def test_webview2_present_on_this_machine(monkeypatch):
    monkeypatch.delenv(desktop.SIMULATE_NO_WEBVIEW2, raising=False)
    assert desktop.webview2_installed() is True


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_single_instance_mutex():
    name = "Local\\SF6TrackerTestMutex"
    first = desktop.SingleInstance(name)
    second = desktop.SingleInstance(name)
    try:
        assert first.acquired is True
        assert second.acquired is False
    finally:
        second.release()
        first.release()
    third = desktop.SingleInstance(name)
    assert third.acquired is True
    third.release()


def test_free_port():
    assert 1024 < desktop.free_port() < 65536
