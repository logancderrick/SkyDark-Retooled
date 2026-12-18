"""Load integration modules without importing Home Assistant.

The SQLite layer (database.py) and media helpers (photo_media.py) only need a
few HA symbols at import time; stubbing them lets the tests run in plain
pytest without a Home Assistant install.
"""

from __future__ import annotations

import importlib.util
import sys
import types
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PKG_DIR = ROOT / "custom_components" / "skydark_calendar"
PKG_NAME = "_skydark_test_pkg"


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def _install_stubs() -> None:
    if "homeassistant" not in sys.modules:
        ha = types.ModuleType("homeassistant")

        core = types.ModuleType("homeassistant.core")
        core.HomeAssistant = type("HomeAssistant", (), {})
        core.ServiceCall = type("ServiceCall", (), {})

        exceptions = types.ModuleType("homeassistant.exceptions")
        exceptions.HomeAssistantError = type("HomeAssistantError", (Exception,), {})

        helpers = types.ModuleType("homeassistant.helpers")
        cv = types.ModuleType("homeassistant.helpers.config_validation")
        cv.string = object()
        cv.datetime = object()
        cv.boolean = object()
        cv.ensure_list = object()
        helpers.config_validation = cv

        ha.core = core
        ha.exceptions = exceptions
        ha.helpers = helpers

        sys.modules["homeassistant"] = ha
        sys.modules["homeassistant.core"] = core
        sys.modules["homeassistant.exceptions"] = exceptions
        sys.modules["homeassistant.helpers"] = helpers
        sys.modules["homeassistant.helpers.config_validation"] = cv

    if "voluptuous" not in sys.modules:
        vol = types.ModuleType("voluptuous")

        class _Marker:
            def __init__(self, *args, **kwargs):
                pass

        vol.Schema = lambda *args, **kwargs: _Marker()
        vol.Required = lambda *args, **kwargs: _Marker()
        vol.Optional = lambda *args, **kwargs: _Marker()
        vol.All = lambda *args, **kwargs: _Marker()
        vol.Any = lambda *args, **kwargs: _Marker()
        vol.Coerce = lambda *args, **kwargs: _Marker()
        vol.Range = lambda *args, **kwargs: _Marker()
        vol.PREVENT_EXTRA = object()
        sys.modules["voluptuous"] = vol

    if PKG_NAME not in sys.modules:
        pkg = types.ModuleType(PKG_NAME)
        pkg.__path__ = [str(PKG_DIR)]
        sys.modules[PKG_NAME] = pkg
        _load(f"{PKG_NAME}.const", PKG_DIR / "const.py")
        _load(f"{PKG_NAME}.database", PKG_DIR / "database.py")
        _load(f"{PKG_NAME}.photo_media", PKG_DIR / "photo_media.py")
        _load(f"{PKG_NAME}.services", PKG_DIR / "services.py")


_install_stubs()

database = sys.modules[f"{PKG_NAME}.database"]
photo_media = sys.modules[f"{PKG_NAME}.photo_media"]
<<<<<<< HEAD
services = sys.modules[f"{PKG_NAME}.services"]
=======
const = sys.modules[f"{PKG_NAME}.const"]
>>>>>>> fix/db-migration-timezones


@pytest.fixture()
def db(tmp_path):
    instance = database.SkydarkDatabase(tmp_path / "skydark.db")
    instance.init()
    return instance
