"""Helpers for storing Skydark photos in Home Assistant media."""

from __future__ import annotations

import base64
import binascii
import re
import uuid
from collections.abc import Iterable
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

from homeassistant.core import HomeAssistant

CALENDAR_MEDIA_FOLDER = "Calendar Images"
_MEDIA_URL_PREFIX = f"/media/local/{quote(CALENDAR_MEDIA_FOLDER)}"
_MEDIA_SOURCE_PREFIX = "media-source://media_source/local"
_DATA_URL_RE = re.compile(
    r"^data:(?P<mime>image/[a-zA-Z0-9.+-]+);base64,(?P<data>.+)$", re.DOTALL
)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB decoded image cap (guard against WS memory spikes)

_MIME_TO_EXT = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
}

_JPEG_MAGIC = b"\xff\xd8\xff"
_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
_GIF_MAGIC_87 = b"GIF87a"
_GIF_MAGIC_89 = b"GIF89a"


def _detect_image_mime(data: bytes) -> str | None:
    """Detect the image MIME type from leading magic bytes."""
    if data.startswith(_JPEG_MAGIC):
        return "image/jpeg"
    if data.startswith(_PNG_MAGIC):
        return "image/png"
    if data.startswith((_GIF_MAGIC_87, _GIF_MAGIC_89)):
        return "image/gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def _normalize_mime_type(mime_type: str) -> str:
    """Lowercase and canonicalize a declared image MIME type."""
    mime_type = mime_type.lower()
    if mime_type == "image/jpg":
        return "image/jpeg"
    return mime_type


def _mime_matches_bytes(mime_type: str, data: bytes) -> bool:
    """Return whether decoded bytes match the declared image MIME type."""
    return _detect_image_mime(data) == _normalize_mime_type(mime_type)


def get_calendar_media_dir(hass: HomeAssistant) -> Path:
    """Return preferred media folder for calendar photos.

    Prefer the configured `local` media directory when available so the folder
    appears in Media > My Media reliably across HA installations.
    """
    media_dirs = getattr(hass.config, "media_dirs", None) or {}
    preferred_root = media_dirs.get("local")
    if preferred_root:
        return (Path(preferred_root) / CALENDAR_MEDIA_FOLDER).resolve()
    return Path(hass.config.path("media", CALENDAR_MEDIA_FOLDER)).resolve()


def ensure_calendar_media_dir(hass: HomeAssistant) -> Path:
    """Create and return the calendar media folder.

    Also ensure the folder exists in any configured media roots so it is
    discoverable in HA's media browser regardless of media_dir setup.
    """
    preferred_dir = get_calendar_media_dir(hass)
    preferred_dir.mkdir(parents=True, exist_ok=True)

    for media_root in _iter_media_roots(hass):
        candidate = (media_root / CALENDAR_MEDIA_FOLDER).resolve()
        candidate.mkdir(parents=True, exist_ok=True)

    return preferred_dir


def save_data_url_to_media(
    hass: HomeAssistant, data_url: str, filename_hint: str | None = None
) -> str:
    """Decode a base64 data URL into media storage and return media URL."""
    match = _DATA_URL_RE.match(data_url)
    if not match:
        raise ValueError("Unsupported image payload. Expected data URL.")

    mime_type = _normalize_mime_type(match.group("mime"))
    encoded = match.group("data")
    # Reject oversized payloads before decoding to limit memory use.
    if len(encoded) > (MAX_UPLOAD_BYTES * 4) // 3 + 16:
        raise ValueError(f"Image is too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")
    try:
        raw_bytes = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as err:
        raise ValueError("Invalid base64 image payload.") from err
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError(f"Image is too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")

    suffix = _extension_for(mime_type)
    if not _mime_matches_bytes(mime_type, raw_bytes):
        raise ValueError("Image data does not match the declared image type.")

    filename = f"{uuid.uuid4().hex}{suffix}"
    media_dir = ensure_calendar_media_dir(hass)
    file_path = media_dir / filename
    file_path.write_bytes(raw_bytes)
    return _to_media_url(filename)


def copy_file_to_media(
    hass: HomeAssistant, source_path: Path, filename_hint: str | None = None
) -> str:
    """Copy a source image file into media storage and return media URL.

    The source must live inside an allowed media root and its bytes must be a
    supported image type. The stored extension is derived only from the detected
    image type, never from the source filename.
    """
    try:
        resolved_source = source_path.resolve()
    except (OSError, ValueError) as err:
        raise ValueError("Could not resolve source image path.") from err

    allowed_roots = list(_iter_media_roots(hass))
    if not any(resolved_source.is_relative_to(root) for root in allowed_roots):
        raise ValueError("Source file is outside the allowed media directories.")

    try:
        stat = resolved_source.stat()
    except OSError as err:
        raise ValueError("Could not read source image file.") from err
    if stat.st_size > MAX_UPLOAD_BYTES:
        raise ValueError(f"Image is too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")

    try:
        raw_bytes = resolved_source.read_bytes()
    except OSError as err:
        raise ValueError("Could not read source image file.") from err
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError(f"Image is too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")

    mime_type = _detect_image_mime(raw_bytes)
    if mime_type is None:
        raise ValueError("Unsupported image type.")
    suffix = _extension_for(mime_type)
    filename = f"{uuid.uuid4().hex}{suffix}"
    media_dir = ensure_calendar_media_dir(hass)
    destination = media_dir / filename
    destination.write_bytes(raw_bytes)
    return _to_media_url(filename)


def delete_managed_media_file(hass: HomeAssistant, file_path_or_url: str) -> None:
    """Delete image file if it belongs to the managed Calendar Images folder."""
    media_dir = get_calendar_media_dir(hass)

    candidate: Path | None = None
    raw = file_path_or_url.strip()

    if raw.startswith(_MEDIA_URL_PREFIX):
        filename = unquote(raw[len(_MEDIA_URL_PREFIX) + 1 :])
        candidate = (media_dir / filename).resolve()
    elif raw.startswith(f"{_MEDIA_SOURCE_PREFIX}/"):
        rel_path = unquote(raw[len(_MEDIA_SOURCE_PREFIX) + 1 :])
        prefix = f"{CALENDAR_MEDIA_FOLDER}/"
        if rel_path.startswith(prefix):
            filename = rel_path[len(prefix) :]
            candidate = (media_dir / filename).resolve()
    elif raw.startswith("/media/local/"):
        # Accept unescaped path style too for backwards compatibility.
        parsed = urlparse(raw)
        local_path = unquote(parsed.path)
        prefix = f"/media/local/{CALENDAR_MEDIA_FOLDER}/"
        if local_path.startswith(prefix):
            filename = local_path[len(prefix) :]
            candidate = (media_dir / filename).resolve()
    else:
        candidate = Path(raw).resolve()

    if candidate and candidate.is_relative_to(media_dir) and candidate.is_file():
        candidate.unlink(missing_ok=True)


def _to_media_url(filename: str) -> str:
    """Create a Home Assistant media URL for a file in Calendar Images."""
    return f"{_MEDIA_URL_PREFIX}/{quote(filename)}"


def to_media_source_url(file_path_or_url: str) -> str:
    """Convert managed media URLs into media-source URLs for frontend resolving."""
    if not file_path_or_url:
        return ""
    raw = file_path_or_url.strip()
    if raw.startswith("media-source://"):
        return raw
    if raw.startswith(_MEDIA_URL_PREFIX + "/"):
        filename = unquote(raw[len(_MEDIA_URL_PREFIX) + 1 :])
        return f"{_MEDIA_SOURCE_PREFIX}/{quote(CALENDAR_MEDIA_FOLDER)}/{quote(filename)}"
    if raw.startswith("/media/local/"):
        parsed = urlparse(raw)
        local_path = unquote(parsed.path)
        prefix = f"/media/local/{CALENDAR_MEDIA_FOLDER}/"
        if local_path.startswith(prefix):
            filename = local_path[len(prefix) :]
            return f"{_MEDIA_SOURCE_PREFIX}/{quote(CALENDAR_MEDIA_FOLDER)}/{quote(filename)}"
    return raw


def _extension_for(mime_type: str | None, filename_hint: str | None = None) -> str:
    """Return the extension for a validated image MIME type.

    The filename hint is accepted for compatibility but intentionally ignored so
    a client-controlled filename can never influence the stored extension.
    """
    if mime_type:
        suffix = _MIME_TO_EXT.get(mime_type.lower())
        if suffix:
            return suffix
    raise ValueError("Unsupported image type.")


def _iter_media_roots(hass: HomeAssistant) -> Iterable[Path]:
    """Yield configured media roots plus /config/media fallback."""
    yielded: set[Path] = set()
    media_dirs = getattr(hass.config, "media_dirs", None) or {}
    for root in media_dirs.values():
        path = Path(root).resolve()
        if path in yielded:
            continue
        yielded.add(path)
        yield path

    fallback = Path(hass.config.path("media")).resolve()
    if fallback not in yielded:
        yield fallback
