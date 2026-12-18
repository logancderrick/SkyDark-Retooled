from __future__ import annotations

import sqlite3
from datetime import UTC, datetime

from conftest import database

# Old schema predating the due_date/points migrations (and index ordering fix).
OLD_TASKS_SCHEMA = """
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  assignee_id TEXT NOT NULL,
  category TEXT,
  frequency TEXT,
  custom_schedule TEXT,
  icon TEXT,
  completed_date TEXT,
  created_at TEXT
);
"""


def _build_old_db(path) -> None:
    conn = sqlite3.connect(str(path))
    conn.executescript(OLD_TASKS_SCHEMA)
    conn.commit()
    conn.close()


def _task_columns(path) -> list[str]:
    with sqlite3.connect(str(path)) as conn:
        return [row[1] for row in conn.execute("PRAGMA table_info(tasks)").fetchall()]


def _index_names(path) -> set[str]:
    with sqlite3.connect(str(path)) as conn:
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'index'"
        ).fetchall()
        return {row[0] for row in rows}


def _user_version(path) -> int:
    with sqlite3.connect(str(path)) as conn:
        return int(conn.execute("PRAGMA user_version").fetchone()[0] or 0)


def test_init_migrates_old_schema_adds_columns_indexes_backup(tmp_path):
    db_path = tmp_path / "skydark.db"
    _build_old_db(db_path)

    database.SkydarkDatabase(db_path).init()

    cols = _task_columns(db_path)
    assert "due_date" in cols
    assert "points" in cols
    indexes = _index_names(db_path)
    assert "idx_tasks_due" in indexes
    assert "idx_tasks_assignee" in indexes
    assert "idx_tasks_completed" in indexes
    assert _user_version(db_path) == database.SCHEMA_VERSION
    assert (tmp_path / "skydark.db.bak-v0").exists()


def test_init_is_idempotent_on_reopen(tmp_path):
    db_path = tmp_path / "skydark.db"
    _build_old_db(db_path)

    database.SkydarkDatabase(db_path).init()
    database.SkydarkDatabase(db_path).init()

    assert _user_version(db_path) == database.SCHEMA_VERSION
    assert _task_columns(db_path).count("due_date") == 1
    # No new backup is produced once the DB is already at the target version.
    assert not (tmp_path / "skydark.db.bak-v2").exists()


def test_get_events_mixed_offsets(db):
    conn = sqlite3.connect(db._path)
    conn.executescript(
        """
        INSERT INTO events (id, title, start_time, end_time) VALUES
        ('e1', 'UTC Z', '2026-06-10T12:00:00Z', '2026-06-10T13:00:00Z'),
        ('e2', 'plus2', '2026-06-10T12:00:00+02:00', '2026-06-10T13:00:00+02:00'),
        ('e3', 'minus5', '2026-06-10T12:00:00-05:00', '2026-06-10T13:00:00-05:00'),
        ('e4', 'naive', '2026-06-10T12:00:00', '2026-06-10T13:00:00');
        """
    )
    conn.commit()
    conn.close()

    # Window 10:00–11:00 UTC only overlaps the +02:00 event (10:00–11:00 UTC).
    events = db.get_events(
        start=datetime(2026, 6, 10, 10, 0, tzinfo=UTC),
        end=datetime(2026, 6, 10, 11, 0, tzinfo=UTC),
    )
    assert {e["title"] for e in events} == {"plus2"}

    # Window 11:30–12:30 UTC overlaps the Z and naive (treated as UTC) events.
    events = db.get_events(
        start=datetime(2026, 6, 10, 11, 30, tzinfo=UTC),
        end=datetime(2026, 6, 10, 12, 30, tzinfo=UTC),
    )
    assert {e["title"] for e in events} == {"UTC Z", "naive"}


def test_get_tasks_due_date_excludes_undated_by_default(db):
    member = db.get_family_members()[0]["id"]
    db.add_task(title="Dated", assignee_id=member, due_date="2026-06-10")
    db.add_task(title="Undated", assignee_id=member)

    due = db.get_tasks(due_date="2026-06-10")
    assert [t["title"] for t in due] == ["Dated"]

    with_undated = db.get_tasks(due_date="2026-06-10", include_undated=True)
    assert {t["title"] for t in with_undated} == {"Dated", "Undated"}

    # Without a due_date filter, all tasks are still returned.
    assert {t["title"] for t in db.get_tasks()} == {"Dated", "Undated"}
