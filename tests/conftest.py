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
        ha.core = core
        sys.modules["homeassistant"] = ha
        sys.modules["homeassistant.core"] = core

    if PKG_NAME not in sys.modules:
        pkg = types.ModuleType(PKG_NAME)
        pkg.__path__ = [str(PKG_DIR)]
        sys.modules[PKG_NAME] = pkg
        _load(f"{PKG_NAME}.const", PKG_DIR / "const.py")
        _load(f"{PKG_NAME}.database", PKG_DIR / "database.py")
        _load(f"{PKG_NAME}.photo_media", PKG_DIR / "photo_media.py")


_install_stubs()

database = sys.modules[f"{PKG_NAME}.database"]
photo_media = sys.modules[f"{PKG_NAME}.photo_media"]
const = sys.modules[f"{PKG_NAME}.const"]


@pytest.fixture()
def db(tmp_path):
    instance = database.SkydarkDatabase(tmp_path / "skydark.db")
    instance.init()
    return instance
