import { describe, expect, it } from "vitest";
import { formatLocalDate, getVisibleEventRange } from "./calendarRange";

describe("calendarRange", () => {
  it("formats local dates without UTC day shifts", () => {
    expect(formatLocalDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("pads the 4-week month window into the past and future", () => {
    const range = getVisibleEventRange(new Date(2026, 5, 10), "month", 7);
    // Week containing Jun 10 2026 starts Sun Jun 7; 4 weeks end Sat Jul 4.
    expect(range.start).toBe("2026-05-31");
    expect(range.end).toBe("2026-07-11");
  });

  it("covers single day with padding", () => {
    const range = getVisibleEventRange(new Date(2026, 5, 10), "day", 2);
    expect(range.start).toBe("2026-06-08");
    expect(range.end).toBe("2026-06-12");
  });
});
