from __future__ import annotations

import os
import time

from conftest import const


def test_start_time_sort_key_orders_mixed_offsets():
    events = [
        {"start_time": "2026-06-10T10:30:00Z"},
        # 12:00+02:00 == 10:00Z, so it must sort before the 10:30Z event.
        {"start_time": "2026-06-10T12:00:00+02:00"},
    ]
    events.sort(key=const.start_time_sort_key)
    assert events[0]["start_time"] == "2026-06-10T12:00:00+02:00"
    assert events[1]["start_time"] == "2026-06-10T10:30:00Z"


def test_start_time_sort_key_puts_missing_start_last():
    events = [
        {"start_time": None},
        {"start_time": "2026-06-10T10:30:00Z"},
    ]
    events.sort(key=const.start_time_sort_key)
    assert events[0]["start_time"] == "2026-06-10T10:30:00Z"
    assert events[1]["start_time"] is None


def test_complete_task_uses_explicit_date_not_host_timezone(db):
    """The caller-supplied (HA-local) date wins over the host OS timezone."""
    has_tzset = hasattr(time, "tzset")
    original_tz = os.environ.get("TZ")
    # Host timezone far ahead of UTC so host-local "today" differs from the
    # explicit HA-local date passed below.
    os.environ["TZ"] = "Pacific/Kiritimati"  # UTC+14
    if has_tzset:
        time.tzset()
    try:
        member = db.get_family_members()[0]["id"]
        task_id = db.add_task("Chore", assignee_id=member)

        ha_local_date = "2000-01-01"
        db.complete_task_and_award_points(task_id, ha_local_date, 5)

        assert db.get_tasks()[0]["completed_date"] == ha_local_date
        assert db.get_points(member) == 5
    finally:
        if original_tz is None:
            os.environ.pop("TZ", None)
        else:
            os.environ["TZ"] = original_tz
        if has_tzset:
            time.tzset()
