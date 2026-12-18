import { describe, expect, it } from "vitest";
import { formatLocalDate } from "../lib/calendarRange";
import { isDueToday } from "./tasks";
import type { Task } from "./tasks";

describe("task local-date semantics", () => {
  it("formats a late-evening local time as the same local date (no UTC shift)", () => {
    expect(formatLocalDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("treats a date-only due_date as local when checking due-today", () => {
    const task: Task = {
      id: "t-oneoff",
      title: "One-off chore",
      assignee_id: "1",
      frequency: "custom",
      custom_schedule: "date",
      due_date: formatLocalDate(new Date()),
      points: 0,
    };
    expect(isDueToday(task)).toBe(true);
  });
});
