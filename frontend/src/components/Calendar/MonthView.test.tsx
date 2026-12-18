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
    // Busy days (>2 events) show no chips; everything is behind "View all 5".
    expect(screen.queryByRole("button", { name: /Event 1, 9:00 AM/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Event 5/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Show all 5 events/i }));
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByRole("button", { name: /Event 5/ })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Event 5/ }));
    expect(onEventClick).toHaveBeenCalledTimes(1);
  });

  it("shows one chip on busy days when measured cell space allows it", () => {
    // jsdom has no layout: stub the real measurements the component takes.
    // Grid cell height 720/4 = 180; header 50, "View all" row 50
    // -> 180 - 50 - 50 = 80 >= 44, so exactly one chip fits.
    const elementProto = Element.prototype;
    const spyRect = vi.spyOn(elementProto, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const el = this as HTMLElement;
      let height = 0;
      if (el.className.includes("items-center justify-between")) height = 50; // day header
      else if (el.getAttribute("aria-label")?.startsWith("Show all")) height = 50; // View all row
      return { height, width: 200, top: 0, left: 0, right: 200, bottom: height, x: 0, y: 0 } as DOMRect;
    });
    const originalClientHeight = Object.getOwnPropertyDescriptor(elementProto, "clientHeight");
    Object.defineProperty(elementProto, "clientHeight", {
      configurable: true,
      get(this: Element) {
        return this.className.includes("grid-rows-4") ? 720 : 0;
      },
    });
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    try {
      render(<MonthView currentDate={new Date(2026, 5, 10)} events={makeEvents("2026-06-10", 5)} familyMembers={members} />);
      // One chip plus the "View all 5" row still present; more chips are suppressed.
      expect(screen.getAllByRole("button", { name: /^Event 1, 9:00 AM/ })).toHaveLength(1);
      expect(screen.queryByRole("button", { name: /^Event 2, 10:00 AM/ })).toBeNull();
      expect(screen.getByRole("button", { name: /Show all 5 events/i })).toBeDefined();
    } finally {
      spyRect.mockRestore();
      if (originalClientHeight) {
        Object.defineProperty(elementProto, "clientHeight", originalClientHeight);
      }
      vi.unstubAllGlobals();
    }
  });
});
