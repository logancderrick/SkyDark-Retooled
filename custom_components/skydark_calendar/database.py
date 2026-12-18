"""SQLite database for Skydark Family Calendar."""

from __future__ import annotations

import json
import logging
import shutil
import sqlite3
import uuid
from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

_LOGGER = logging.getLogger(__name__)

# Whitelist for _column_exists to prevent SQL injection (PRAGMA table_info doesn't support params).
_ALLOWED_TABLES = frozenset({
    "family_members", "events", "tasks", "lists", "list_items",
    "meal_recipes", "meal_ingredients", "meals", "app_settings",
    "photos", "rewards", "points_log",
})

SCHEMA_VERSION = 2

TABLES = """
CREATE TABLE IF NOT EXISTS family_members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  avatar_url TEXT,
  initial TEXT,
  sort_order INTEGER,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  start_time TEXT NOT NULL,
  end_time TEXT,
  all_day INTEGER DEFAULT 0,
  location TEXT,
  calendar_id TEXT,
  calendar_ids TEXT,
  external_id TEXT,
  external_source TEXT,
  recurrence_rule TEXT,
  color TEXT,
  created_at TEXT,
  updated_at TEXT,
  FOREIGN KEY (calendar_id) REFERENCES family_members(id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  assignee_id TEXT NOT NULL,
  category TEXT,
  frequency TEXT,
  custom_schedule TEXT,
  icon TEXT,
  points INTEGER DEFAULT 0,
  completed_date TEXT,
  created_at TEXT,
  due_date TEXT,
  FOREIGN KEY (assignee_id) REFERENCES family_members(id)
);

CREATE TABLE IF NOT EXISTS lists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT,
  icon TEXT,
  sort_order INTEGER,
  created_at TEXT,
  owner_id TEXT,
  list_type TEXT DEFAULT 'general',
  FOREIGN KEY (owner_id) REFERENCES family_members(id)
);

CREATE TABLE IF NOT EXISTS list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL,
  content TEXT NOT NULL,
  completed INTEGER DEFAULT 0,
  sort_order INTEGER,
  created_at TEXT,
  FOREIGN KEY (list_id) REFERENCES lists(id)
);

CREATE TABLE IF NOT EXISTS meal_recipes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image_url TEXT,
  instructions TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS meal_ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  name TEXT NOT NULL,
  quantity TEXT,
  unit TEXT,
  FOREIGN KEY (recipe_id) REFERENCES meal_recipes(id)
);

CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  recipe_url TEXT,
  ingredients TEXT,
  image_url TEXT,
  instructions TEXT,
  meal_date TEXT NOT NULL,
  meal_type TEXT NOT NULL,
  created_at TEXT,
  meal_recipe_id TEXT,
  FOREIGN KEY (meal_recipe_id) REFERENCES meal_recipes(id)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  caption TEXT,
  uploaded_by TEXT,
  album_id TEXT,
  created_at TEXT,
  FOREIGN KEY (uploaded_by) REFERENCES family_members(id)
);

CREATE TABLE IF NOT EXISTS rewards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  points_required INTEGER NOT NULL,
  description TEXT,
  icon TEXT
);

CREATE TABLE IF NOT EXISTS points_log (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  points INTEGER,
  reason TEXT,
  task_id TEXT,
  created_at TEXT,
  FOREIGN KEY (member_id) REFERENCES family_members(id)
);
"""

INDEXES = """
CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_time);
CREATE INDEX IF NOT EXISTS idx_events_calendar ON events(calendar_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);
CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed_date);
CREATE INDEX IF NOT EXISTS idx_list_items_list ON list_items(list_id);
CREATE INDEX IF NOT EXISTS idx_points_log_member ON points_log(member_id);
"""


def _local_today() -> str:
    """Return today's date in the host's local timezone as an ISO date string."""
    return datetime.now().astimezone().date().isoformat()


def _completion_date(completed_date: str | datetime | None) -> str:
    """Normalize a completion date to an ISO 'YYYY-MM-DD' string.

    Home Assistant callers pass their configured-local date explicitly
    (``dt_util.now().date().isoformat()``); direct DB callers that omit it get
    the host-local date as a pure stdlib fallback.
    """
    if not completed_date:
        return _local_today()
    if isinstance(completed_date, datetime):
        return completed_date.date().isoformat()
    return str(completed_date)[:10]


def _row_to_dict(cursor: sqlite3.Cursor, row: tuple) -> dict[str, Any]:
    return {cursor.description[i][0]: row[i] for i in range(len(row))}


class SkydarkDatabase:
    """SQLite database wrapper for Skydark Calendar."""

    def __init__(self, path: str | Path) -> None:
        self._path = str(path)

    @contextmanager
    def _connection(self) -> Generator[sqlite3.Connection, None, None]:
        conn = sqlite3.connect(
            self._path,
            timeout=30,
            check_same_thread=False,
        )
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA foreign_keys=ON")
            conn.execute("PRAGMA busy_timeout=30000")
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _column_exists(self, conn: sqlite3.Connection, table: str, column: str) -> bool:
        if table not in _ALLOWED_TABLES:
            return False
        cur = conn.execute(f"PRAGMA table_info({table})")
        return any(row[1] == column for row in cur.fetchall())

    def init(self) -> None:
        """Create tables, migrate columns, then create indexes (in that order)."""
        def _init(conn: sqlite3.Connection) -> None:
            old_version = int(conn.execute("PRAGMA user_version").fetchone()[0] or 0)
            cur = conn.execute(
                "SELECT COUNT(*) FROM sqlite_master "
                "WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
            )
            has_tables = int(cur.fetchone()[0] or 0) > 0

            if self._path != ":memory:" and has_tables and old_version < SCHEMA_VERSION:
                backup_path = f"{self._path}.bak-v{old_version}"
                shutil.copy2(self._path, backup_path)
                _LOGGER.info(
                    "Backed up database before migrating v%s -> v%s: %s",
                    old_version,
                    SCHEMA_VERSION,
                    backup_path,
                )

            conn.execute("PRAGMA journal_mode=WAL")
            conn.executescript(TABLES)
            # Migrations for existing DBs: add new columns if missing
            if not self._column_exists(conn, "tasks", "points"):
                conn.execute("ALTER TABLE tasks ADD COLUMN points INTEGER DEFAULT 0")
            if not self._column_exists(conn, "tasks", "due_date"):
                conn.execute("ALTER TABLE tasks ADD COLUMN due_date TEXT")
            if not self._column_exists(conn, "lists", "owner_id"):
                conn.execute("ALTER TABLE lists ADD COLUMN owner_id TEXT")
            if not self._column_exists(conn, "lists", "list_type"):
                conn.execute("ALTER TABLE lists ADD COLUMN list_type TEXT DEFAULT 'general'")
            if not self._column_exists(conn, "meals", "meal_recipe_id"):
                conn.execute("ALTER TABLE meals ADD COLUMN meal_recipe_id TEXT")
            if not self._column_exists(conn, "events", "calendar_ids"):
                conn.execute("ALTER TABLE events ADD COLUMN calendar_ids TEXT")
            if not self._column_exists(conn, "meals", "image_url"):
                conn.execute("ALTER TABLE meals ADD COLUMN image_url TEXT")
            if not self._column_exists(conn, "meals", "instructions"):
                conn.execute("ALTER TABLE meals ADD COLUMN instructions TEXT")
            if not self._column_exists(conn, "meal_recipes", "image_url"):
                conn.execute("ALTER TABLE meal_recipes ADD COLUMN image_url TEXT")
            if not self._column_exists(conn, "meal_recipes", "instructions"):
                conn.execute("ALTER TABLE meal_recipes ADD COLUMN instructions TEXT")
            conn.executescript(INDEXES)
            self._seed_default_family_members(conn)
            conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")

        with self._connection() as conn:
            _init(conn)

    def _seed_default_family_members(self, conn: sqlite3.Connection) -> None:
        """Seed one neutral profile when the database has no family members.

        Tasks, events and lists reference family_members by id; a single generic
        profile keeps first-run flows working without shipping personal names.
        Users can rename it or add their own profiles in SkyDark Settings.
        """
        cur = conn.execute("SELECT COUNT(*) FROM family_members")
        count = int(cur.fetchone()[0] or 0)
        if count > 0:
            return

        now = datetime.now(UTC).isoformat()
        conn.execute(
            """
            INSERT INTO family_members
            (id, name, color, avatar_url, initial, sort_order, created_at)
            VALUES (?, ?, ?, NULL, ?, ?, ?)
            """,
            ("1", "Family", "#C8E6F5", "F", 1, now),
        )

    # Family members
    def get_family_members(self) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT * FROM family_members ORDER BY sort_order, name"
            )
            return [dict(row) for row in cur.fetchall()]

    def add_family_member(
        self,
        name: str,
        color: str,
        initial: str | None = None,
        avatar_url: str | None = None,
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        init = (initial or (name[0].upper() if name else "?"))
        with self._connection() as conn:
            cur = conn.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM family_members")
            sort_order = cur.fetchone()[0]
            conn.execute(
                "INSERT INTO family_members (id, name, color, initial, avatar_url, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (id_, name, color, init, avatar_url, sort_order, now),
            )
        return id_

    def update_family_member(
        self,
        id_: str,
        name: str | None = None,
        color: str | None = None,
        initial: str | None = None,
        avatar_url: str | None = None,
        sort_order: int | None = None,
    ) -> None:
        updates = []
        values: list[Any] = []
        if name is not None:
            updates.append("name = ?")
            values.append(name)
        if color is not None:
            updates.append("color = ?")
            values.append(color)
        if initial is not None:
            updates.append("initial = ?")
            values.append(initial)
        if avatar_url is not None:
            updates.append("avatar_url = ?")
            values.append(avatar_url)
        if sort_order is not None:
            updates.append("sort_order = ?")
            values.append(sort_order)
        if not updates:
            return
        values.append(id_)
        with self._connection() as conn:
            conn.execute(
                f"UPDATE family_members SET {', '.join(updates)} WHERE id = ?",  # noqa: S608 - allowlisted columns, parameterized values
                values,
            )

    def delete_family_member(self, id_: str) -> None:
        """Delete a family member, reassigning or detaching everything that references them.

        SQLite foreign keys are enforced, so a plain DELETE fails whenever the
        member owns tasks, events, lists or photos. Tasks and points history must
        stay attached to a real member (NOT NULL columns); everything else is
        detached or reassigned so no data silently disappears.
        """
        with self._connection() as conn:
            cur = conn.execute("SELECT COUNT(*) FROM family_members")
            total = int(cur.fetchone()[0] or 0)
            if total <= 1:
                raise ValueError("Cannot delete the last family member")
            cur = conn.execute(
                "SELECT id FROM family_members WHERE id != ? ORDER BY sort_order, name LIMIT 1",
                (id_,),
            )
            row = cur.fetchone()
            if row is None:
                raise ValueError("No remaining family member to reassign data to")
            fallback_id = str(row[0])

            conn.execute(
                "UPDATE tasks SET assignee_id = ? WHERE assignee_id = ?",
                (fallback_id, id_),
            )
            conn.execute(
                "UPDATE points_log SET member_id = ? WHERE member_id = ?",
                (fallback_id, id_),
            )
            conn.execute(
                "UPDATE lists SET owner_id = NULL WHERE owner_id = ?",
                (id_,),
            )
            conn.execute(
                "UPDATE photos SET uploaded_by = NULL WHERE uploaded_by = ?",
                (id_,),
            )

            # Events can belong to several profiles via calendar_ids JSON.
            cur = conn.execute(
                "SELECT id, calendar_id, calendar_ids FROM events "
                "WHERE calendar_id = ? OR (calendar_ids IS NOT NULL AND calendar_ids LIKE ?)",
                (id_, "%" + id_ + "%"),
            )
            for event_row in cur.fetchall():
                remaining: list[str] = []
                raw_ids = event_row["calendar_ids"]
                if raw_ids:
                    try:
                        parsed = json.loads(raw_ids)
                        if isinstance(parsed, list):
                            remaining = [str(x) for x in parsed if str(x) != id_]
                        elif isinstance(parsed, str) and parsed != id_:
                            remaining = [parsed]
                    except (TypeError, ValueError):
                        remaining = [x.strip() for x in str(raw_ids).split(",") if x.strip() and x.strip() != id_]
                calendar_id = event_row["calendar_id"]
                if calendar_id == id_:
                    calendar_id = remaining[0] if remaining else None
                conn.execute(
                    "UPDATE events SET calendar_id = ?, calendar_ids = ? WHERE id = ?",
                    (
                        calendar_id,
                        json.dumps(remaining) if remaining else None,
                        event_row["id"],
                    ),
                )

            conn.execute("DELETE FROM family_members WHERE id = ?", (id_,))

    # Events
    def get_events(
        self,
        start: datetime | None = None,
        end: datetime | None = None,
    ) -> list[dict]:
        with self._connection() as conn:
            if start and end:
                # Overlap query: include events that started before the window but
                # are still running inside it (multi-day and all-day events).
                # datetime() treats naive ISO strings as UTC and honours numeric
                # offsets; replace 'Z' with '+00:00' so SQLite parses that too.
                cur = conn.execute(
                    "SELECT * FROM events "
                    "WHERE datetime(REPLACE(start_time, 'Z', '+00:00')) <= datetime(REPLACE(?, 'Z', '+00:00')) "
                    "AND datetime(REPLACE(COALESCE(NULLIF(end_time, ''), start_time), 'Z', '+00:00')) >= datetime(REPLACE(?, 'Z', '+00:00')) "
                    "ORDER BY start_time",
                    (end.isoformat(), start.isoformat()),
                )
            else:
                cur = conn.execute("SELECT * FROM events ORDER BY start_time")
            return [dict(row) for row in cur.fetchall()]

    def _filter_member_ids(
        self, conn: sqlite3.Connection, provided_ids: list[str], operation: str
    ) -> list[str]:
        """Deduplicate profile ids and keep only existing family_members rows."""
        deduped_ids: list[str] = []
        for mid in provided_ids:
            if mid and mid not in deduped_ids:
                deduped_ids.append(mid)
        safe_ids: list[str] = []
        for mid in deduped_ids:
            cur = conn.execute(
                "SELECT 1 FROM family_members WHERE id = ? LIMIT 1",
                (mid,),
            )
            if cur.fetchone() is not None:
                safe_ids.append(mid)
            else:
                _LOGGER.warning("%s: unknown calendar_id '%s' ignored", operation, mid)
        return safe_ids

    def add_event(
        self,
        title: str,
        start_time: datetime,
        end_time: datetime | None = None,
        all_day: bool = False,
        calendar_id: str | None = None,
        calendar_ids: list[str] | None = None,
        description: str | None = None,
        location: str | None = None,
        color: str | None = None,
        recurrence_rule: str | None = None,
        external_id: str | None = None,
        external_source: str | None = None,
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            # Support multi-assignment while keeping legacy calendar_id for FK/index.
            provided_ids = calendar_ids or ([calendar_id] if calendar_id else [])
            safe_calendar_ids = self._filter_member_ids(conn, provided_ids, "add_event")
            safe_calendar_id = safe_calendar_ids[0] if safe_calendar_ids else None
            conn.execute(
                """INSERT INTO events (id, title, description, start_time, end_time, all_day, location, calendar_id, calendar_ids, external_id, external_source, recurrence_rule, color, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    id_,
                    title,
                    description or "",
                    start_time.isoformat(),
                    end_time.isoformat() if end_time else None,
                    1 if all_day else 0,
                    location or "",
                    safe_calendar_id,
                    json.dumps(safe_calendar_ids) if safe_calendar_ids else None,
                    external_id,
                    external_source,
                    recurrence_rule,
                    color,
                    now,
                    now,
                ),
            )
        return id_

    def update_event(self, id_: str, **kwargs: Any) -> None:
        allowed = {"title", "description", "start_time", "end_time", "all_day", "location", "calendar_id", "calendar_ids", "color", "recurrence_rule"}
        updates = []
        values = []
        with self._connection() as conn:
            # Validate profile ids the same way add_event does (FK safety).
            if "calendar_ids" in kwargs:
                raw_ids = kwargs.get("calendar_ids")
                if isinstance(raw_ids, str):
                    provided_ids = [x.strip() for x in raw_ids.split(",") if x.strip()]
                elif isinstance(raw_ids, list):
                    provided_ids = [str(x) for x in raw_ids if str(x).strip()]
                else:
                    provided_ids = []
                safe_ids = self._filter_member_ids(conn, provided_ids, "update_event")
                kwargs["calendar_ids"] = safe_ids if safe_ids else None
                kwargs["calendar_id"] = safe_ids[0] if safe_ids else None
            elif "calendar_id" in kwargs:
                raw_cid = kwargs.get("calendar_id")
                safe_ids = self._filter_member_ids(
                    conn, [str(raw_cid)] if raw_cid else [], "update_event"
                )
                kwargs["calendar_id"] = safe_ids[0] if safe_ids else None

            for k, v in kwargs.items():
                if k not in allowed:
                    continue
                if k in ("start_time", "end_time") and hasattr(v, "isoformat"):
                    v = v.isoformat()
                if k == "end_time" and v == "":
                    v = None
                if k == "all_day":
                    v = 1 if v else 0
                if k == "calendar_ids":
                    v = json.dumps(v) if isinstance(v, list) else v
                updates.append(f"{k} = ?")
                values.append(v)
            if not updates:
                return
            values.append(datetime.now(UTC).isoformat())
            values.append(id_)
            updates.append("updated_at = ?")
            conn.execute(
                f"UPDATE events SET {', '.join(updates)} WHERE id = ?",  # noqa: S608 - allowlisted columns, parameterized values
                values,
            )

    def delete_event(self, id_: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM events WHERE id = ?", (id_,))

    # Tasks
    def get_tasks(
        self,
        assignee_id: str | None = None,
        due_date: str | None = None,
        completed_date: str | None = None,
        include_completed: bool = True,
        include_undated: bool = False,
    ) -> list[dict]:
        """Return tasks, optionally filtered by assignee, due date or completion.

        When ``due_date`` is given, undated tasks are intentionally excluded by
        default so they are not counted as "due today"; pass
        ``include_undated=True`` to also include tasks with no due date.
        """
        with self._connection() as conn:
            q = "SELECT * FROM tasks WHERE 1=1"
            params: list[Any] = []
            if assignee_id:
                q += " AND assignee_id = ?"
                params.append(assignee_id)
            if due_date is not None:
                if include_undated:
                    q += " AND (due_date = ? OR due_date IS NULL)"
                else:
                    q += " AND due_date = ?"
                params.append(due_date)
            if completed_date is not None:
                q += " AND completed_date = ?"
                params.append(completed_date)
            if not include_completed:
                q += " AND completed_date IS NULL"
            q += " ORDER BY created_at"
            cur = conn.execute(q, params)
            return [dict(row) for row in cur.fetchall()]

    def add_task(
        self,
        title: str,
        assignee_id: str,
        category: str | None = None,
        frequency: str = "daily",
        icon: str | None = None,
        points: int = 0,
        due_date: str | None = None,
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO tasks (id, title, assignee_id, category, frequency, icon, points, due_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (id_, title, assignee_id, category, frequency, icon, points, due_date, now),
            )
        return id_

    def update_task(
        self,
        task_id: str,
        title: str | None = None,
        assignee_id: str | None = None,
        category: str | None = None,
        frequency: str | None = None,
        icon: str | None = None,
        points: int | None = None,
        due_date: str | None = None,
    ) -> None:
        updates = []
        values: list[Any] = []
        if title is not None:
            updates.append("title = ?")
            values.append(title)
        if assignee_id is not None:
            updates.append("assignee_id = ?")
            values.append(assignee_id)
        if category is not None:
            updates.append("category = ?")
            values.append(category)
        if frequency is not None:
            updates.append("frequency = ?")
            values.append(frequency)
        if icon is not None:
            updates.append("icon = ?")
            values.append(icon)
        if points is not None:
            updates.append("points = ?")
            values.append(points)
        if due_date is not None:
            updates.append("due_date = ?")
            values.append(due_date)
        if not updates:
            return
        values.append(task_id)
        with self._connection() as conn:
            conn.execute(
                f"UPDATE tasks SET {', '.join(updates)} WHERE id = ?",  # noqa: S608 - allowlisted columns, parameterized values
                values,
            )

    def get_task(self, task_id: str) -> dict | None:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,))
            row = cur.fetchone()
            return dict(row) if row else None

    def complete_task(self, task_id: str, completed_date: str | datetime | None = None) -> None:
        d = _completion_date(completed_date)
        with self._connection() as conn:
            conn.execute(
                "UPDATE tasks SET completed_date = ? WHERE id = ?",
                (d, task_id),
            )

    def complete_task_and_award_points(
        self,
        task_id: str,
        completed_date: str | datetime | None = None,
        points: int = 0,
    ) -> None:
        """Mark task complete and award points to assignee in one transaction.

        Awarding is idempotent per completion day: completing an already-completed
        task on the same day does not insert duplicate points rows (which would
        let repeated checkbox taps farm points).
        """
        d = _completion_date(completed_date)
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT assignee_id, completed_date FROM tasks WHERE id = ?", (task_id,)
            )
            row = cur.fetchone()
            if not row:
                return
            assignee_id = row[0]
            previous_completed = str(row[1])[:10] if row[1] else None
            conn.execute(
                "UPDATE tasks SET completed_date = ? WHERE id = ?",
                (d, task_id),
            )
            if points > 0 and assignee_id and previous_completed != d:
                id_ = str(uuid.uuid4())
                now = datetime.now(UTC).isoformat()
                conn.execute(
                    "INSERT INTO points_log (id, member_id, points, reason, task_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (id_, assignee_id, points, "Task completed", task_id, now),
                )

    def uncomplete_task(self, task_id: str) -> None:
        """Clear completion and reverse the points awarded by the latest completion."""
        with self._connection() as conn:
            conn.execute(
                "UPDATE tasks SET completed_date = NULL WHERE id = ?",
                (task_id,),
            )
            cur = conn.execute(
                "SELECT id FROM points_log WHERE task_id = ? AND reason = 'Task completed' "
                "ORDER BY created_at DESC LIMIT 1",
                (task_id,),
            )
            row = cur.fetchone()
            if row is not None:
                conn.execute("DELETE FROM points_log WHERE id = ?", (row[0],))

    def delete_task(self, task_id: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))

    # Lists
    def get_lists(self) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM lists ORDER BY sort_order, name")
            return [dict(row) for row in cur.fetchall()]

    def add_list(
        self,
        name: str,
        color: str | None = None,
        owner_id: str | None = None,
        list_type: str = "general",
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            cur = conn.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM lists")
            sort_order = cur.fetchone()[0]
            conn.execute(
                "INSERT INTO lists (id, name, color, sort_order, created_at, owner_id, list_type) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (id_, name, color or "#E8D8F5", sort_order, now, owner_id, list_type),
            )
        return id_

    def delete_list(self, list_id: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM list_items WHERE list_id = ?", (list_id,))
            conn.execute("DELETE FROM lists WHERE id = ?", (list_id,))

    def get_list_items(self, list_id: str) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT * FROM list_items WHERE list_id = ? ORDER BY sort_order, created_at",
                (list_id,),
            )
            return [dict(row) for row in cur.fetchall()]

    def get_all_list_items(self) -> dict[str, list[dict]]:
        """Return all list items keyed by list_id (single query, avoids N+1)."""
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT * FROM list_items ORDER BY list_id, sort_order, created_at"
            )
            rows = [dict(row) for row in cur.fetchall()]
        result: dict[str, list[dict]] = {}
        for row in rows:
            lid = row["list_id"]
            if lid not in result:
                result[lid] = []
            result[lid].append(row)
        return result

    def add_list_item(self, list_id: str, content: str) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM list_items WHERE list_id = ?",
                (list_id,),
            )
            sort_order = cur.fetchone()[0]
            conn.execute(
                "INSERT INTO list_items (id, list_id, content, completed, sort_order, created_at) VALUES (?, ?, ?, 0, ?, ?)",
                (id_, list_id, content, sort_order, now),
            )
        return id_

    def toggle_list_item(self, item_id: str) -> None:
        with self._connection() as conn:
            conn.execute(
                "UPDATE list_items SET completed = 1 - completed WHERE id = ?",
                (item_id,),
            )

    def set_list_item_completed(self, item_id: str, completed: bool) -> None:
        """Set an explicit checked state (idempotent; safe for retries)."""
        with self._connection() as conn:
            conn.execute(
                "UPDATE list_items SET completed = ? WHERE id = ?",
                (1 if completed else 0, item_id),
            )

    def delete_list_item(self, item_id: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM list_items WHERE id = ?", (item_id,))

    # Meals
    def get_meals(self, start_date: str | None = None, end_date: str | None = None) -> list[dict]:
        with self._connection() as conn:
            if start_date and end_date:
                cur = conn.execute(
                    "SELECT * FROM meals WHERE meal_date >= ? AND meal_date <= ? ORDER BY meal_date, meal_type",
                    (start_date, end_date),
                )
            else:
                cur = conn.execute("SELECT * FROM meals ORDER BY meal_date")
            return [dict(row) for row in cur.fetchall()]

    def add_meal(
        self,
        name: str,
        meal_date: str,
        meal_type: str = "dinner",
        recipe_url: str | None = None,
        ingredients: str | None = None,
        image_url: str | None = None,
        instructions: str | None = None,
        meal_recipe_id: str | None = None,
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO meals (id, name, recipe_url, ingredients, image_url, instructions, meal_date, meal_type, created_at, meal_recipe_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    id_,
                    name,
                    recipe_url,
                    ingredients,
                    image_url,
                    instructions,
                    meal_date,
                    meal_type,
                    now,
                    meal_recipe_id,
                ),
            )
        return id_

    def update_meal(
        self,
        meal_id: str,
        name: str | None = None,
        meal_recipe_id: str | None = None,
        ingredients: str | None = None,
        image_url: str | None = None,
        instructions: str | None = None,
    ) -> None:
        updates = []
        values: list[Any] = []
        if name is not None:
            updates.append("name = ?")
            values.append(name)
        if meal_recipe_id is not None:
            updates.append("meal_recipe_id = ?")
            values.append(meal_recipe_id)
        if ingredients is not None:
            updates.append("ingredients = ?")
            values.append(ingredients)
        if image_url is not None:
            updates.append("image_url = ?")
            values.append(image_url)
        if instructions is not None:
            updates.append("instructions = ?")
            values.append(instructions)
        if not updates:
            return
        values.append(meal_id)
        with self._connection() as conn:
            conn.execute(
                f"UPDATE meals SET {', '.join(updates)} WHERE id = ?",  # noqa: S608 - allowlisted columns, parameterized values
                values,
            )

    def delete_meal(self, meal_id: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM meals WHERE id = ?", (meal_id,))

    # Meal recipes and ingredients (for library and shopping list)
    def get_meal_recipes(self) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM meal_recipes ORDER BY name")
            return [dict(row) for row in cur.fetchall()]

    def add_meal_recipe(
        self,
        name: str,
        ingredients: list[dict] | None = None,
        image_url: str | None = None,
        instructions: str | None = None,
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO meal_recipes (id, name, image_url, instructions, created_at) VALUES (?, ?, ?, ?, ?)",
                (id_, name, image_url, instructions, now),
            )
            if ingredients:
                for ing in ingredients:
                    ing_id = str(uuid.uuid4())
                    conn.execute(
                        "INSERT INTO meal_ingredients (id, recipe_id, name, quantity, unit) VALUES (?, ?, ?, ?, ?)",
                        (
                            ing_id,
                            id_,
                            ing.get("name", ""),
                            ing.get("quantity", ""),
                            ing.get("unit", ""),
                        ),
                    )
        return id_

    def get_meal_recipe_ingredients(self, recipe_id: str) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT * FROM meal_ingredients WHERE recipe_id = ? ORDER BY name",
                (recipe_id,),
            )
            return [dict(row) for row in cur.fetchall()]

    def get_shopping_list(self, start_date: str, end_date: str) -> list[dict]:
        """Aggregate ingredients from meals in date range; each row has name, quantity, unit, meal_date, meal_name."""
        with self._connection() as conn:
            cur = conn.execute(
                """
                SELECT mi.name, mi.quantity, mi.unit, m.meal_date, m.meal_type, m.name AS meal_name
                FROM meals m
                JOIN meal_recipes mr ON m.meal_recipe_id = mr.id
                JOIN meal_ingredients mi ON mi.recipe_id = mr.id
                WHERE m.meal_date >= ? AND m.meal_date <= ?
                ORDER BY mi.name, m.meal_date
                """,
                (start_date, end_date),
            )
            return [dict(row) for row in cur.fetchall()]

    # App settings (e.g. PIN hash)
    def get_settings(self) -> dict[str, str]:
        with self._connection() as conn:
            cur = conn.execute("SELECT key, value FROM app_settings")
            return {row[0]: row[1] for row in cur.fetchall()}

    def save_setting(self, key: str, value: str) -> None:
        with self._connection() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)",
                (key, value),
            )

    # Photos
    def add_photo(
        self,
        file_path: str,
        caption: str | None = None,
        uploaded_by: str | None = None,
    ) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO photos (id, file_path, caption, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?)",
                (id_, file_path, caption, uploaded_by, now),
            )
        return id_

    def get_photos(self) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM photos ORDER BY created_at DESC")
            return [dict(row) for row in cur.fetchall()]

    def get_photo(self, photo_id: str) -> dict | None:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM photos WHERE id = ?", (photo_id,))
            row = cur.fetchone()
            return dict(row) if row else None

    def delete_photo(self, photo_id: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM photos WHERE id = ?", (photo_id,))

    # Rewards / points
    def get_points(self, member_id: str) -> int:
        with self._connection() as conn:
            cur = conn.execute(
                "SELECT COALESCE(SUM(points), 0) FROM points_log WHERE member_id = ?",
                (member_id,),
            )
            return cur.fetchone()[0] or 0

    def add_points(self, member_id: str, points: int, reason: str, task_id: str | None = None) -> str:
        id_ = str(uuid.uuid4())
        now = datetime.now(UTC).isoformat()
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO points_log (id, member_id, points, reason, task_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (id_, member_id, points, reason, task_id, now),
            )
        return id_

    def get_rewards(self) -> list[dict]:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM rewards ORDER BY points_required")
            return [dict(row) for row in cur.fetchall()]

    def add_reward(self, name: str, points_required: int, description: str | None = None, icon: str | None = None) -> str:
        id_ = str(uuid.uuid4())
        with self._connection() as conn:
            conn.execute(
                "INSERT INTO rewards (id, name, points_required, description, icon) VALUES (?, ?, ?, ?, ?)",
                (id_, name, points_required, description or "", icon),
            )
        return id_

    def get_reward(self, reward_id: str) -> dict | None:
        with self._connection() as conn:
            cur = conn.execute("SELECT * FROM rewards WHERE id = ?", (reward_id,))
            row = cur.fetchone()
            return dict(row) if row else None

    def delete_reward(self, reward_id: str) -> None:
        with self._connection() as conn:
            conn.execute("DELETE FROM rewards WHERE id = ?", (reward_id,))

    def redeem_reward(self, member_id: str, reward_id: str) -> bool:
        """Deduct points for reward atomically; returns True if member had enough points."""
        with self._connection() as conn:
            conn.execute("BEGIN EXCLUSIVE")
            cur = conn.execute(
                "SELECT name, points_required FROM rewards WHERE id = ?", (reward_id,)
            )
            row = cur.fetchone()
            if not row:
                return False
            reward_name = row[0]
            cost = row[1]

            cur = conn.execute(
                "SELECT COALESCE(SUM(points), 0) FROM points_log WHERE member_id = ?",
                (member_id,),
            )
            current = cur.fetchone()[0] or 0

            if current < cost:
                return False

            id_ = str(uuid.uuid4())
            now = datetime.now(UTC).isoformat()
            conn.execute(
                "INSERT INTO points_log (id, member_id, points, reason, task_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (id_, member_id, -cost, "Redeemed: " + reward_name, None, now),
            )
            return True
