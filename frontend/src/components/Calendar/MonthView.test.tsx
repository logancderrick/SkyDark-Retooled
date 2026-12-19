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

/**
 * jsdom has no layout, so stub the measured chip-viewport height the component
 * reads (`.month-cell-viewport` clientHeight). Returns a cleanup function.
 */
function stubChipViewportHeight(height: number): () => void {
  const elementProto = Element.prototype;
  const originalClientHeight = Object.getOwnPropertyDescriptor(elementProto, "clientHeight");
  Object.defineProperty(elementProto, "clientHeight", {
    configurable: true,
    get(this: Element) {
      return (this as HTMLElement).className.includes("month-cell-viewport") ? height : 0;
    },
  });
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  return () => {
    if (originalClientHeight) {
      Object.defineProperty(elementProto, "clientHeight", originalClientHeight);
    }
    vi.unstubAllGlobals();
  };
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
    // Busy days (>2 events) show no chips; everything is behind "View all 5".
    expect(screen.queryByRole("button", { name: /Event 1, 9:00 AM/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Event 5/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Show all 5 events/i }));
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByRole("button", { name: /Event 5/ })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Event 5/ }));
    expect(onEventClick).toHaveBeenCalledTimes(1);
  });

  it("shows one chip on busy days when measured space allows it", () => {
    // Viewport 50px tall -> content 50-6=44, which fits exactly one 36px chip.
    const restore = stubChipViewportHeight(50);
    try {
      render(<MonthView currentDate={new Date(2026, 5, 10)} events={makeEvents("2026-06-10", 5)} familyMembers={members} />);
      // One chip plus the "View all 5" row still present; more chips are suppressed.
      expect(screen.getAllByRole("button", { name: /^Event 1, 9:00 AM/ })).toHaveLength(1);
      expect(screen.queryByRole("button", { name: /^Event 2, 10:00 AM/ })).toBeNull();
      expect(screen.getByRole("button", { name: /Show all 5 events/i })).toBeDefined();
    } finally {
      restore();
    }
  });

  it("renders a 6-week grid with 42 cells when weeks=6", () => {
    render(
      <MonthView
        currentDate={new Date(2026, 5, 10)}
        events={[]}
        familyMembers={members}
        weeks={6}
      />,
    );
    expect(screen.getAllByRole("group")).toHaveLength(42);
  });

  it("shows up to three chips on a busy day when the viewport fits them", () => {
    // Viewport 150px tall -> content 144, which fits three 36px chips.
    const restore = stubChipViewportHeight(150);
    try {
      render(<MonthView currentDate={new Date(2026, 5, 10)} events={makeEvents("2026-06-10", 5)} familyMembers={members} />);
      // MAX_PREVIEW_EVENTS caps the preview at three chips; the rest stay behind "View all 5".
      expect(screen.getAllByRole("button", { name: /^Event 1, 9:00 AM/ })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: /^Event 2, 10:00 AM/ })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: /^Event 3, 11:00 AM/ })).toHaveLength(1);
      expect(screen.queryByRole("button", { name: /^Event 4, 12:00 PM/ })).toBeNull();
      expect(screen.getByRole("button", { name: /Show all 5 events/i })).toBeDefined();
    } finally {
      restore();
    }
  });

  it("never clips a chip on a non-busy day when events don't all fit", () => {
    // Three events on a day that only has room for two chips (viewport 90 -> content 84).
    const restore = stubChipViewportHeight(90);
    try {
      render(<MonthView currentDate={new Date(2026, 5, 10)} events={makeEvents("2026-06-10", 3)} familyMembers={members} />);
      // The first two chips fit; the third is suppressed behind "View all 3".
      expect(screen.getAllByRole("button", { name: /^Event 1, 9:00 AM/ })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: /^Event 2, 10:00 AM/ })).toHaveLength(1);
      expect(screen.queryByRole("button", { name: /^Event 3, 11:00 AM/ })).toBeNull();
      // The footer's rendered label shows the day's total (3), not the hidden count.
      expect(screen.getByText("View all 3")).toBeDefined();
      expect(screen.getByRole("button", { name: /Show all 3 events/i })).toBeDefined();
    } finally {
      restore();
    }
  });
});
