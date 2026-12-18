import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import MonthView from "./MonthView";
import type { CalendarEvent } from "../../types/calendar";

const members = [{ id: "1", name: "Alex", color: "#C8E6F5", initial: "A" }];

function makeEvents(dateStr: string, count: number): CalendarEvent[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i}`,
    title: `Event ${i + 1}`,
    start_time: `${dateStr}T${String(9 + i).padStart(2, "0")}:00:00`,
    end_time: `${dateStr}T${String(10 + i).padStart(2, "0")}:00:00`,
    calendar_id: ["1"],
  }));
}

describe("MonthView", () => {
  it("renders 4 weeks and opens the day panel for busy days", () => {
    const onEventClick = vi.fn();
    const date = new Date(2026, 5, 10);
    const events = makeEvents("2026-06-10", 5);
    render(
      <MonthView
        currentDate={date}
        events={events}
        familyMembers={members}
        onEventClick={onEventClick}
      />,
    );

    // 28 day cells in the 4-week grid.
    expect(screen.getAllByRole("group")).toHaveLength(28);
    // Only the first two events are shown as chips; the rest are behind "View all 5".
    expect(screen.getByRole("button", { name: /Event 1, 9:00 AM/ })).toBeDefined();
    expect(screen.queryByRole("button", { name: /Event 5/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Show all 5 events/i }));
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByRole("button", { name: /Event 5/ })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Event 5/ }));
    expect(onEventClick).toHaveBeenCalledTimes(1);
  });
});
