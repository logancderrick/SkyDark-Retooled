import { useEffect, useMemo, useRef, useState } from "react";
import {
  format,
  startOfWeek,
  addDays,
  isSameMonth,
  isToday,
  parseISO,
} from "date-fns";
import type { CalendarEvent } from "../../types/calendar";
import type { FamilyMember } from "../../types/calendar";
import { getEventColorStyleForDisplay, getEventTintStyleForDisplay } from "./EventColorPattern";
import Modal from "../Common/Modal";

const MAX_PREVIEW_EVENTS = 2;
const MAX_PHONE_DOTS = 4;

/** True on phone widths (<640px): month cells collapse to date + color dots. */
function useIsPhone(): boolean {
  const query = "(max-width: 639px)";
  const [phone, setPhone] = useState(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const onChange = () => setPhone(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return phone;
}
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Ref whose current node is published as state, so effects can observe it once attached. */
function useMeasuredRef<T extends Element>() {
  const [node, setNode] = useState<T | null>(null);
  return { node, ref: setNode };
}

interface MonthViewProps {
  currentDate: Date;
  events: CalendarEvent[];
  familyMembers: FamilyMember[];
  /** Per remote calendar entity_id -> hex color */
  remoteCalendarColors?: Record<string, string>;
  onDateClick?: (date: Date) => void;
  onEventClick?: (event: CalendarEvent) => void;
}

function eventTimeLabel(event: CalendarEvent): string {
  if (event.all_day) return "All day";
  const start = parseISO(event.start_time);
  if (Number.isNaN(start.getTime())) return "";
  const startLabel = format(start, "h:mm a");
  if (!event.end_time) return startLabel;
  const end = parseISO(event.end_time);
  if (Number.isNaN(end.getTime())) return startLabel;
  return `${startLabel} – ${format(end, "h:mm a")}`;
}

export default function MonthView({
  currentDate,
  events,
  familyMembers,
  remoteCalendarColors,
  onDateClick,
  onEventClick,
}: MonthViewProps) {
  const weekStart = startOfWeek(currentDate);
  const weekStartTs = weekStart.getTime();
  const focusMonth = addDays(weekStart, 14);
  const [dayModalKey, setDayModalKey] = useState<string | null>(null);
  const isPhone = useIsPhone();
  const gridRef = useRef<HTMLDivElement | null>(null);
  // Measured geometry inside a day cell decides whether a busy day can show one
  // chip above the "View all N" row. Heights are read from the real DOM (header
  // and row refs + ResizeObserver) so the wall/TV root font scaling at >=1920px
  // can't skew the estimate the way the old hard-coded 148px cellH threshold did.
  const [dayHeaderH, setDayHeaderH] = useState(0);
  const [cellH, setCellH] = useState(0);
  const [viewAllRowH, setViewAllRowH] = useState(0);
  const dayHeaderBox = useMeasuredRef<HTMLDivElement>();
  const viewAllBox = useMeasuredRef<HTMLButtonElement>();
  useEffect(() => {
    const grid = gridRef.current;
    const dayHeader = dayHeaderBox.node;
    const viewAll = viewAllBox.node;
    if (typeof ResizeObserver === "undefined" || (!grid && !dayHeader && !viewAll)) return;
    const measureAll = () => {
      if (grid) setCellH(grid.clientHeight / 4);
      if (dayHeader) setDayHeaderH(dayHeader.getBoundingClientRect().height);
      if (viewAll) setViewAllRowH(viewAll.getBoundingClientRect().height);
    };
    measureAll();
    const ro = new ResizeObserver(measureAll);
    if (grid) ro.observe(grid);
    if (dayHeader) ro.observe(dayHeader);
    if (viewAll) ro.observe(viewAll);
    return () => ro.disconnect();
  }, [isPhone, dayHeaderBox.node, viewAllBox.node]);
  // A chip is a 44px touch target: it may only render when the cell fits the
  // header, the chip and the "View all" row without the chip painting under the
  // row. 2px safety margin absorbs sub-pixel layout rounding.
  const roomForChipWithViewAll =
    cellH > 0 &&
    dayHeaderH > 0 &&
    viewAllRowH > 0 &&
    cellH - dayHeaderH - viewAllRowH >= 44 + 2;
  const days = useMemo(
    () => Array.from({ length: 28 }, (_, i) => addDays(new Date(weekStartTs), i)),
    [weekStartTs],
  );

  // Group events into a day -> events[] map once per render instead of scanning
  // the full event list for every cell (28x).
  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const d of days) map.set(format(d, "yyyy-MM-dd"), []);
    const sorted = [...events].sort((a, b) => {
      const aAll = Boolean(a.all_day);
      const bAll = Boolean(b.all_day);
      if (aAll !== bAll) return aAll ? -1 : 1;
      return parseISO(a.start_time).getTime() - parseISO(b.start_time).getTime();
    });
    for (const ev of sorted) {
      const start = parseISO(ev.start_time);
      if (Number.isNaN(start.getTime())) continue;
      const startKey = format(start, "yyyy-MM-dd");
      const end = ev.end_time ? parseISO(ev.end_time) : start;
      const endKey = Number.isNaN(end.getTime()) ? startKey : format(end, "yyyy-MM-dd");
      for (const d of days) {
        const key = format(d, "yyyy-MM-dd");
        if (key >= startKey && key <= endKey) map.get(key)?.push(ev);
      }
    }
    return map;
  }, [days, events]);

  const modalDate = useMemo(
    () => (dayModalKey ? days.find((d) => format(d, "yyyy-MM-dd") === dayModalKey) ?? null : null),
    [dayModalKey, days],
  );
  const modalEvents = dayModalKey ? eventsByDay.get(dayModalKey) ?? [] : [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 sm:gap-2">
      {/* Weekday header */}
      <div className="grid shrink-0 grid-cols-7 gap-1 sm:gap-2">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="rounded-lg bg-skydark-surface-muted py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-skydark-text-secondary"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* 4-week grid that fills the available height; each day scrolls internally */}
      <div ref={gridRef} className="grid min-h-0 flex-1 grid-cols-7 grid-rows-4 gap-1 sm:gap-2">
        {days.map((d) => {
          const dayKey = format(d, "yyyy-MM-dd");
          const dayEvents = eventsByDay.get(dayKey) ?? [];
          // Cells are short: when there are more than MAX_PREVIEW_EVENTS events, show none and let the
          // full-width "View all N" row stand in, so no chip can ever paint under it.
          const visibleEvents =
            dayEvents.length > MAX_PREVIEW_EVENTS ? (roomForChipWithViewAll ? dayEvents.slice(0, 1) : []) : dayEvents;
          const overflowCount = dayEvents.length > MAX_PREVIEW_EVENTS ? dayEvents.length : 0;
          const isCurrentMonth = isSameMonth(d, focusMonth);
          const today = isToday(d);
          const isWeekend = d.getDay() === 0 || d.getDay() === 6;
          const dayLabel = format(d, "EEEE, MMMM d");

          if (isPhone) {
            return (
              <button
                key={dayKey}
                type="button"
                data-compact
                onClick={() => setDayModalKey(dayKey)}
                aria-label={`${dayLabel}: ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}. Open day`}
                className={`flex min-h-[44px] min-w-0 flex-col items-center justify-start gap-1 overflow-hidden rounded-xl border px-0.5 py-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent ${
                  today
                    ? "border-skydark-accent bg-skydark-surface ring-1 ring-skydark-accent/35"
                    : isWeekend
                      ? "border-skydark-border bg-skydark-surface-muted/50"
                      : "border-skydark-border bg-skydark-surface"
                } ${isCurrentMonth ? "" : "opacity-65"}`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                    today ? "bg-skydark-accent text-white" : "text-skydark-text"
                  }`}
                >
                  {format(d, "d")}
                </span>
                {dayEvents.length > 0 && (
                  <span className="flex flex-wrap items-center justify-center gap-0.5" aria-hidden>
                    {dayEvents.slice(0, MAX_PHONE_DOTS).map((ev) => (
                      <span
                        key={ev.id}
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: getEventColorStyleForDisplay(ev, familyMembers, remoteCalendarColors)
                            .borderColor,
                        }}
                      />
                    ))}
                  </span>
                )}
                {dayEvents.length > MAX_PHONE_DOTS && (
                  <span className="text-[11px] font-semibold leading-none text-skydark-text-secondary">
                    +{dayEvents.length - MAX_PHONE_DOTS}
                  </span>
                )}
              </button>
            );
          }

          return (
            <div
              key={dayKey}
              role="group"
              aria-label={`${dayLabel}: ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}`}
              className={`group flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border transition-colors ${
                today
                  ? "border-skydark-accent bg-skydark-surface ring-1 ring-skydark-accent/35"
                  : isWeekend
                    ? "border-skydark-border bg-skydark-surface-muted/50"
                    : "border-skydark-border bg-skydark-surface"
              } ${isCurrentMonth ? "" : "opacity-65"}`}
            >
              {/* Day header: date button adds an event; count opens the day panel */}
              <div ref={dayHeaderBox.ref} className="flex shrink-0 items-center justify-between gap-1 px-1.5 pb-1 pt-1.5">
                <button
                  type="button"
                  data-compact
                  onClick={(e) => {
                    e.stopPropagation();
                    onDateClick?.(d);
                  }}
                  aria-label={`Add event on ${dayLabel}`}
                  title={`Add event on ${dayLabel}`}
                  className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8 sm:text-[13px] ${
                    today
                      ? "bg-skydark-accent text-white shadow-sm"
                      : isCurrentMonth
                        ? "text-skydark-text hover:bg-skydark-surface-hover"
                        : "text-skydark-text-secondary hover:bg-skydark-surface-hover"
                  }`}
                >
                  {format(d, "d")}
                </button>
                {dayEvents.length > 0 && (
                  <button
                    type="button"
                    data-compact
                    onClick={(e) => {
                      e.stopPropagation();
                      setDayModalKey(dayKey);
                    }}
                    aria-label={`View all ${dayEvents.length} events on ${dayLabel}`}
                    className="min-h-[44px] min-w-[44px] rounded-full bg-skydark-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-skydark-text-secondary transition-colors hover:bg-skydark-surface-hover hover:text-skydark-text focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent sm:min-h-0 sm:min-w-0"
                  >
                    {dayEvents.length}
                  </button>
                )}
              </div>

              {/* Scrollable event list. Touch-friendly chips, native momentum scroll. */}
              <div
                className="month-cell-viewport skydark-day-scroll min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden overscroll-contain px-1.5 pb-1.5"
                style={{ touchAction: "pan-y" }}
              >
                {dayEvents.length === 0 ? (
                  <button
                    type="button"
                    data-compact
                    onClick={(e) => {
                      e.stopPropagation();
                      onDateClick?.(d);
                    }}
                    aria-label={`Add event on ${dayLabel}`}
                    className="h-full w-full rounded-lg px-2 py-1 text-xs font-medium text-skydark-text-secondary opacity-60 transition-opacity hover:bg-skydark-surface-hover focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                  >
                    + Add
                  </button>
                ) : (
                  visibleEvents.map((ev) => {
                    const tint = getEventTintStyleForDisplay(
                      ev,
                      familyMembers,
                      remoteCalendarColors,
                    );
                    const { borderColor } = getEventColorStyleForDisplay(
                      ev,
                      familyMembers,
                      remoteCalendarColors,
                    );
                    const timeLabel = eventTimeLabel(ev);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        data-compact
                        onClick={(e) => {
                          e.stopPropagation();
                          onEventClick?.(ev);
                        }}
                        title={`${ev.title}${timeLabel ? ` · ${timeLabel}` : ""}`}
                        aria-label={`${ev.title}${timeLabel ? `, ${timeLabel}` : ""}`}
                        className="flex min-h-[44px] w-full min-w-0 items-center gap-1.5 rounded-lg border border-skydark-border/60 px-1.5 py-1 text-left transition-all hover:shadow-sm active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent"
                        style={{
                          ...tint,
                          borderLeftWidth: 4,
                          borderLeftColor: borderColor,
                        }}
                      >
                        {!ev.all_day && timeLabel && (
                          <span className="shrink-0 text-[10px] font-semibold tabular-nums text-skydark-text-secondary">
                            {timeLabel.split(" – ")[0]}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-skydark-text">
                          {ev.title}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {overflowCount > 0 && (
                <button
                  ref={viewAllBox.ref}
                  type="button"
                  data-compact
                  onClick={(e) => {
                    e.stopPropagation();
                    setDayModalKey(dayKey);
                  }}
                  aria-label={`Show all ${dayEvents.length} events on ${dayLabel}`}
                  className="month-view-all-row mx-1.5 mb-1.5 flex min-h-[44px] min-w-[44px] shrink-0 flex-none items-center justify-center rounded-lg bg-skydark-surface-muted px-2 text-[11px] font-semibold text-skydark-text-secondary transition-colors hover:bg-skydark-surface-hover hover:text-skydark-text focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent"
                >
                  View all {dayEvents.length}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Day detail panel: comfortable scrolling + large tap targets for busy days */}
      <Modal
        open={!!modalDate}
        onClose={() => setDayModalKey(null)}
        title={modalDate ? format(modalDate, "EEEE, MMMM d") : ""}
        variant="slideRight"
        rightAction={
          modalDate ? (
            <button
              type="button"
              data-compact
              onClick={() => {
                const target = modalDate;
                setDayModalKey(null);
                onDateClick?.(target);
              }}
              aria-label="Add event on this day"
              className="min-h-[44px] min-w-[44px] rounded-lg bg-skydark-accent px-2.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              + Add
            </button>
          ) : null
        }
      >
        {modalEvents.length === 0 ? (
          <p className="text-sm text-skydark-text-secondary">No events on this day.</p>
        ) : (
          <ul className="space-y-2">
            {modalEvents.map((ev) => {
              const { borderColor } = getEventColorStyleForDisplay(
                ev,
                familyMembers,
                remoteCalendarColors,
              );
              return (
                <li key={ev.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDayModalKey(null);
                      onEventClick?.(ev);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-skydark-border bg-skydark-surface p-3 text-left transition-colors hover:bg-skydark-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent"
                    style={{ borderLeftWidth: 5, borderLeftColor: borderColor }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-skydark-text">{ev.title}</p>
                      <p className="mt-0.5 text-sm text-skydark-text-secondary">
                        {eventTimeLabel(ev)}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    </div>
  );
}
