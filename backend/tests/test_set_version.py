import importlib.util
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "set_version.py"
spec = importlib.util.spec_from_file_location("set_version", SCRIPT)
set_version = importlib.util.module_from_spec(spec)
spec.loader.exec_module(set_version)


def test_version_from_tag():
    assert set_version.version_from_tag("v0.2.0") == "0.2.0"
    assert set_version.version_from_tag("v1.10.3") == "1.10.3"


@pytest.mark.parametrize("bad", ["0.2.0", "v0.2", "v0.2.0-beta", "release-1", "v0.2.0.1", ""])
def test_rejects_non_release_tags(bad):
    with pytest.raises(ValueError):
        set_version.version_from_tag(bad)


def test_stamp_rewrites_only_the_version(tmp_path):
    init = tmp_path / "__init__.py"
    init.write_text('"""doc"""\n\n__version__ = "0.1.0"\n', encoding="utf-8")
    assert set_version.stamp("v3.4.5", init) == "3.4.5"
    assert init.read_text(encoding="utf-8") == '"""doc"""\n\n__version__ = "3.4.5"\n'


# ------------------------------------------------------------ release packaging

PKG = Path(__file__).resolve().parents[2] / "scripts" / "package_release.py"
pspec = importlib.util.spec_from_file_location("package_release", PKG)
package_release = importlib.util.module_from_spec(pspec)
pspec.loader.exec_module(package_release)


def test_package_release_zip_and_checksum(tmp_path):
    import hashlib
    import zipfile

    app = tmp_path / "sf6_tracker"
    (app / "_internal" / "frontend").mkdir(parents=True)
    (app / "sf6_tracker.exe").write_bytes(b"MZ fake")
    (app / "_internal" / "frontend" / "index.html").write_text("<title>SF6 Tracker</title>")
    zip_path = package_release.package("v0.2.0", app=app, out=tmp_path / "release")
    assert zip_path.name == "sf6_tracker-v0.2.0-win64.zip"
    with zipfile.ZipFile(zip_path) as zf:
        names = zf.namelist()
    assert sorted(names) == ["sf6_tracker/_internal/frontend/index.html", "sf6_tracker/sf6_tracker.exe"]
    sums = (tmp_path / "release" / "SHA256SUMS.txt").read_text()
    assert sums == f"{hashlib.sha256(zip_path.read_bytes()).hexdigest()}  sf6_tracker-v0.2.0-win64.zip\n"


def test_package_release_rejects_bad_tag_or_missing_build(tmp_path):
    with pytest.raises(ValueError):
        package_release.package("0.2.0", app=tmp_path, out=tmp_path / "r")
    with pytest.raises(FileNotFoundError):
        package_release.package("v0.2.0", app=tmp_path / "nope", out=tmp_path / "r")


def test_build_ships_dotnet_config_next_to_exe():
    """Downloaded releases are internet-marked; .NET must be allowed to load bundled DLLs."""
    root = Path(__file__).resolve().parents[2]
    config = (root / "packaging" / "sf6_tracker.exe.config").read_text(encoding="utf-8")
    assert '<loadFromRemoteSources enabled="true" />' in config
    build = (root / "scripts" / "build.ps1").read_text(encoding="utf-8")
    assert r"dist\sf6_tracker\sf6_tracker.exe.config" in build


def test_build_excludes_dev_only_pillow():
    """Pillow is only for scripts/make_icon.py; it must not be packaged into the app."""
    spec = (Path(__file__).resolve().parents[2] / "packaging" / "sf6_tracker.spec").read_text(encoding="utf-8")
    assert '"PIL"' in spec.split("excludes=")[1].split("]")[0]
