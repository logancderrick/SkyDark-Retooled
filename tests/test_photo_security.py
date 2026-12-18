"""Security tests for photo upload and serving."""

from __future__ import annotations

import base64
import os
from pathlib import Path
from types import SimpleNamespace

import pytest
from conftest import photo_media, services

_PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)
_PNG_B64 = base64.b64encode(_PNG_BYTES).decode()
_JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"JFIF\x00" + b"\x00" * 20 + b"\xff\xd9"


def _make_media_hass(tmp_path):
    media_dir = tmp_path / "media"
    return SimpleNamespace(
        config=SimpleNamespace(
            media_dirs={"local": str(media_dir)},
            path=lambda *p: str(media_dir.joinpath(*p)),
        )
    )


def test_data_url_filename_hint_does_not_control_extension(tmp_path):
    hass = _make_media_hass(tmp_path)
    url = photo_media.save_data_url_to_media(
        hass, f"data:image/png;base64,{_PNG_B64}", filename_hint="x.html"
    )
    assert url.endswith(".png")
    assert ".html" not in url


def test_data_url_svg_rejected(tmp_path):
    hass = _make_media_hass(tmp_path)
    svg = "data:image/svg+xml;base64," + base64.b64encode(b"<svg></svg>").decode()
    with pytest.raises(ValueError, match="Unsupported image type"):
        photo_media.save_data_url_to_media(hass, svg)


def test_data_url_mime_mismatch_rejected(tmp_path):
    hass = _make_media_hass(tmp_path)
    for payload in (b"hello", b"<html></html>"):
        data_url = "data:image/png;base64," + base64.b64encode(payload).decode()
        with pytest.raises(ValueError, match="does not match"):
            photo_media.save_data_url_to_media(hass, data_url)


def test_data_url_mime_alias_and_case_normalized(tmp_path):
    hass = _make_media_hass(tmp_path)
    jpeg_b64 = base64.b64encode(_JPEG_BYTES).decode()
    url = photo_media.save_data_url_to_media(
        hass, f"data:image/jpg;base64,{jpeg_b64}"
    )
    assert url.endswith(".jpg")

    png_b64 = base64.b64encode(_PNG_BYTES).decode()
    url = photo_media.save_data_url_to_media(
        hass, f"data:image/PNG;base64,{png_b64}"
    )
    assert url.endswith(".png")


def test_copy_file_to_media_rejects_non_image(tmp_path):
    hass = _make_media_hass(tmp_path)
    media_root = Path(hass.config.media_dirs["local"])
    media_root.mkdir(parents=True, exist_ok=True)
    for name, content in (
        ("x.txt", b"hello"),
        ("x.html", b"<html></html>"),
        ("x.svg", b"<svg></svg>"),
    ):
        src = media_root / name
        src.write_bytes(content)
        with pytest.raises(ValueError):
            photo_media.copy_file_to_media(hass, src)


def test_copy_file_to_media_rejects_outside_media_roots(tmp_path):
    config_dir = tmp_path / "config"
    config_dir.mkdir()
    src = config_dir / "photo.png"
    src.write_bytes(_PNG_BYTES)

    hass = _make_media_hass(tmp_path)
    with pytest.raises(ValueError, match="outside the allowed media directories"):
        photo_media.copy_file_to_media(hass, src)


def test_copy_file_to_media_rejects_oversize(tmp_path):
    hass = _make_media_hass(tmp_path)
    media_root = Path(hass.config.media_dirs["local"])
    media_root.mkdir(parents=True, exist_ok=True)
    src = media_root / "big.png"
    src.write_bytes(_PNG_BYTES)
    os.truncate(src, photo_media.MAX_UPLOAD_BYTES + 1)
    with pytest.raises(ValueError, match="too large"):
        photo_media.copy_file_to_media(hass, src)


def test_copy_file_to_media_accepts_png_and_jpeg(tmp_path):
    hass = _make_media_hass(tmp_path)
    media_root = Path(hass.config.media_dirs["local"])
    media_root.mkdir(parents=True, exist_ok=True)
    for data, ext in ((_PNG_BYTES, ".png"), (_JPEG_BYTES, ".jpg")):
        src = media_root / f"source{ext}"
        src.write_bytes(data)
        url = photo_media.copy_file_to_media(hass, src)
        assert url.endswith(ext)


def test_get_allowed_photo_source_roots_excludes_config_dir(tmp_path):
    config_dir = tmp_path / "config"
    media_local = tmp_path / "media_local"
    config_dir.mkdir()
    media_local.mkdir()

    def _path(*parts):
        if parts and parts[0] == "media":
            return str((config_dir / "media").joinpath(*parts[1:]))
        return str(config_dir.joinpath(*parts))

    hass = SimpleNamespace(
        config=SimpleNamespace(
            config_dir=str(config_dir),
            media_dirs={"local": str(media_local)},
            path=_path,
        )
    )
    roots = services._get_allowed_photo_source_roots(hass)
    assert Path(config_dir).resolve() not in roots
    assert Path(media_local).resolve() in roots
    assert Path(config_dir / "media").resolve() in roots
