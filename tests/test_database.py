from __future__ import annotations

import base64
import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from conftest import photo_media


def _iso(dt: datetime) -> str:
    return dt.isoformat()


def test_init_seeds_one_neutral_member(db):
    members = db.get_family_members()
    assert len(members) == 1
    assert members[0]["name"] == "Family"
    assert members[0]["id"] == "1"


def test_get_events_includes_overlapping_multiday_event(db):
    now = datetime(2026, 6, 10, 12, 0, tzinfo=UTC)
    db.add_event(
        title="Conference",
        start_time=now - timedelta(days=3),
        end_time=now + timedelta(days=3),
    )
    db.add_event(
        title="Past meeting",
        start_time=now - timedelta(days=10),
        end_time=now - timedelta(days=9),
    )

    events = db.get_events(
        start=now - timedelta(hours=1),
        end=now + timedelta(hours=1),
    )
    titles = [e["title"] for e in events]
    assert titles == ["Conference"]


def test_delete_family_member_reassigns_and_detaches_references(db):
    first = db.get_family_members()[0]["id"]
    second = db.add_family_member("Second", "#FFD4D4")

    db.add_task(title="Chore", assignee_id=first)
    db.add_event(
        title="Event",
        start_time=datetime.now(UTC),
        calendar_id=first,
        calendar_ids=[first, second],
    )
    list_id = db.add_list("Groceries", owner_id=first)
    db.add_list_item(list_id, "Milk")
    db.add_points(first, 5, "test")

    db.delete_family_member(first)

    members = db.get_family_members()
    assert [m["id"] for m in members] == [second]
    assert db.get_tasks()[0]["assignee_id"] == second
    assert db.get_events()[0]["calendar_id"] == second
    assert json.loads(db.get_events()[0]["calendar_ids"]) == [second]
    assert db.get_lists()[0]["owner_id"] is None
    assert db.get_points(second) == 5


def test_update_event_filters_unknown_calendar_ids(db):
    member_a = db.get_family_members()[0]["id"]
    member_b = db.add_family_member("Second", "#FFD4D4")
    event_id = db.add_event(
        title="Event",
        start_time=datetime.now(UTC),
        calendar_id=member_a,
        calendar_ids=[member_a],
    )
    db.update_event(event_id, calendar_ids=["no-such", member_b], calendar_id="no-such")
    event = db.get_events()[0]
    assert event["calendar_id"] == member_b
    assert json.loads(event["calendar_ids"]) == [member_b]
    # Explicit empty list clears assignment instead of FK-failing.
    db.update_event(event_id, calendar_ids=[])
    event = db.get_events()[0]
    assert event["calendar_id"] is None
    assert event["calendar_ids"] is None


def test_update_event_clears_end_time(db):
    now = datetime.now(UTC)
    event_id = db.add_event(
        title="Event",
        start_time=now,
        end_time=now + timedelta(hours=1),
    )
    assert db.get_events()[0]["end_time"] is not None
    db.update_event(event_id, end_time=None)
    assert db.get_events()[0]["end_time"] is None
    db.update_event(event_id, end_time=now + timedelta(hours=2))
    assert db.get_events()[0]["end_time"] is not None
    db.update_event(event_id, end_time="")
    assert db.get_events()[0]["end_time"] is None


def test_delete_last_family_member_raises(db):
    only = db.get_family_members()[0]["id"]
    with pytest.raises(ValueError):
        db.delete_family_member(only)


def test_complete_and_uncomplete_task(db):
    member = db.get_family_members()[0]["id"]
    task_id = db.add_task(title="Dishes", assignee_id=member)
    db.complete_task_and_award_points(task_id, None, 5)
    assert db.get_tasks()[0]["completed_date"] is not None
    assert db.get_points(member) == 5
    # Double-completing on the same day must not award points twice.
    db.complete_task_and_award_points(task_id, None, 5)
    assert db.get_points(member) == 5
    db.uncomplete_task(task_id)
    assert db.get_tasks()[0]["completed_date"] is None
    assert db.get_points(member) == 0
    # Re-completing after uncomplete awards points once again.
    db.complete_task_and_award_points(task_id, None, 5)
    assert db.get_points(member) == 5


def test_set_list_item_completed_is_idempotent(db):
    list_id = db.add_list("To do")
    item_id = db.add_list_item(list_id, "Bread")
    db.set_list_item_completed(item_id, True)
    db.set_list_item_completed(item_id, True)
    assert db.get_all_list_items()[list_id][0]["completed"] == 1
    db.set_list_item_completed(item_id, False)
    assert db.get_all_list_items()[list_id][0]["completed"] == 0


def test_photo_media_rejects_oversized_payload(tmp_path):
    hass = SimpleNamespace(
        config=SimpleNamespace(media_dirs={"local": str(tmp_path)}, path=lambda *p: str(tmp_path.joinpath(*p)))
    )
    huge = "data:image/png;base64," + "A" * 21_000_000
    with pytest.raises(ValueError, match="too large"):
        photo_media.save_data_url_to_media(hass, huge)


def test_photo_media_saves_valid_payload(tmp_path):
    hass = SimpleNamespace(
        config=SimpleNamespace(media_dirs={"local": str(tmp_path)}, path=lambda *p: str(tmp_path.joinpath(*p)))
    )
    png_b64 = (
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    )
    url = photo_media.save_data_url_to_media(hass, f"data:image/png;base64,{png_b64}")
    assert url.startswith("/media/local/Calendar%20Images/")
    saved = list((tmp_path / "Calendar Images").iterdir())
    assert len(saved) == 1
    assert saved[0].suffix == ".png"
    assert saved[0].read_bytes() == base64.b64decode(png_b64)
