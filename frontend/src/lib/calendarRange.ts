import { addDays, startOfWeek } from "date-fns";

export type CalendarViewMode = "month" | "month6" | "week" | "day";

/** Local calendar date as YYYY-MM-DD (avoids UTC shifting events to the wrong day). */
export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Date range to fetch for the currently visible calendar window, padded so
 * multi-day events straddling the edges are included.
 */
export function getVisibleEventRange(
  currentDate: Date,
  viewMode: CalendarViewMode,
  padDays = 14,
): { start: string; end: string } {
  let start: Date;
  let end: Date;
  if (viewMode === "month" || viewMode === "month6") {
    start = startOfWeek(currentDate);
    end = addDays(start, viewMode === "month6" ? 41 : 27);
  } else if (viewMode === "week") {
    start = startOfWeek(currentDate);
    end = addDays(start, 6);
  } else {
    start = currentDate;
    end = currentDate;
  }
  return {
    start: formatLocalDate(addDays(start, -padDays)),
    end: formatLocalDate(addDays(end, padDays)),
  };
}
