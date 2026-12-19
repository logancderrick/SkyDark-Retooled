import { useEffect, useMemo, useState } from "react";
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

const MAX_PREVIEW_EVENTS = 3;
const MAX_PHONE_DOTS = 4;
/** Visual chip height (44px hit area comes from the data-compact ::after). */
const CHIP_MIN_H = 36;
/** space-y-[4px] gap between chips. */
const CHIP_GAP = 4;
/** pb-[6px] bottom padding of the chip scroll viewport. */
const CHIP_LIST_PAD_BOTTOM = 6;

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
  /** Number of weeks in the grid (4 = classic month, 6 = compact month). */
  weeks?: number;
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

interface MonthDayCellProps {
  d: Date;
  dayEvents: CalendarEvent[];
  familyMembers: FamilyMember[];
  remoteCalendarColors?: Record<string, string>;
  focusMonth: Date;
  onDateClick?: (date: Date) => void;
  onEventClick?: (event: CalendarEvent) => void;
  onOpenDay: (dayKey: string) => void;
}

function MonthDayCell({
  d,
  dayEvents,
  familyMembers,
  remoteCalendarColors,
  focusMonth,
  onDateClick,
  onEventClick,
  onOpenDay,
}: MonthDayCellProps) {
  const dayKey = format(d, "yyyy-MM-dd");
  // Measure THIS cell's chip viewport (not a shared/last cell), because a busy
  // day's "View all N" footer shrinks its flex-1 viewport versus an empty cell.
  const [chipViewportH, setChipViewportH] = useState(0);
  const chipViewportBox = useMeasuredRef<HTMLDivElement>();
  useEffect(() => {
    const viewport = chipViewportBox.node;
    if (!viewport || typeof ResizeObserver === "undefined") return;
    const measure = () => setChipViewportH(viewport.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(viewport);
    return () => ro.disconnect();
  }, [chipViewportBox.node]);

  // A chip is a 36px visual target (44px hit area via data-compact). It may only
  // render when it fits fully inside the scroll viewport above the "View all N"
  // row, so it can never paint (or scroll) under that row. This applies to every
  // day — a 3-event day must not render a clipped third chip either.
  const chipContentH = chipViewportH - CHIP_LIST_PAD_BOTTOM;
  const roomForChip = chipViewportH > 0 && chipContentH >= CHIP_MIN_H;
  const maxChipsThatFit = roomForChip
    ? Math.max(1, Math.floor((chipContentH + CHIP_GAP) / (CHIP_MIN_H + CHIP_GAP)))
    : 0;
  // Show as many chips as fully fit (capped at MAX_PREVIEW_EVENTS); the rest stay
  // behind the "View all N" row. The footer renders as soon as anything is hidden
  // and the first measure runs with chipViewportH === 0, so the footer's space is
  // reserved before we count how many chips fit — chips never paint under it.
  const visibleEvents = dayEvents.slice(
    0,
    Math.min(dayEvents.length, MAX_PREVIEW_EVENTS, maxChipsThatFit),
  );
  // The footer always reports the day's total event count, never the number of
  // chips we hid. hasHidden just gates whether the footer is shown.
  const hasHidden = visibleEvents.length < dayEvents.length;
  const overflowCount = hasHidden ? dayEvents.length : 0;
  const isCurrentMonth = isSameMonth(d, focusMonth);
  const today = isToday(d);
  const isWeekend = d.getDay() === 0 || d.getDay() === 6;
  const dayLabel = format(d, "EEEE, MMMM d");

  return (
    <div
      role="group"
      aria-label={`${dayLabel}: ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}`}
      className={`group flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border transition-colors ${
        today
          ? "border-skydark-accent bg-skydark-surface ring-1 ring-skydark-accent/35"
          : isWeekend
            ? "border-skydark-border bg-skydark-surface-muted/50"
            : "border-skydark-border bg-skydark-surface"
      } ${isCurrentMonth ? "" : "opacity-50"}`}
    >
      {/* Day header: date button adds an event; inline count opens the day panel */}
      <div className="flex shrink-0 items-center justify-between gap-1 px-1.5 pb-1 pt-1.5">
        <button
          type="button"
          data-compact
          onClick={(e) => {
            e.stopPropagation();
            onDateClick?.(d);
          }}
          aria-label={`Add event on ${dayLabel}`}
          title={`Add event on ${dayLabel}`}
          className={`flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent ${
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
              onOpenDay(dayKey);
            }}
            aria-label={`View all ${dayEvents.length} events on ${dayLabel}`}
            className="flex h-5 shrink-0 items-center justify-center rounded-full bg-skydark-surface-muted px-1.5 text-xs font-semibold tabular-nums text-skydark-text-secondary transition-colors hover:bg-skydark-surface-hover hover:text-skydark-text focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent"
          >
            {dayEvents.length}
          </button>
        )}
      </div>

      {/* Scrollable event list. Touch-friendly chips, native momentum scroll. */}
      <div
        ref={chipViewportBox.ref}
        className="month-cell-viewport skydark-day-scroll min-h-0 flex-1 space-y-[4px] overflow-y-auto overflow-x-hidden overscroll-contain px-1.5 pb-[6px]"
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
                className="flex h-[36px] w-full min-w-0 items-center gap-1.5 rounded-lg border border-skydark-border/60 px-1.5 text-left transition-all hover:shadow-sm active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent"
                style={{
                  ...tint,
                  borderLeftWidth: 4,
                  borderLeftColor: borderColor,
                }}
              >
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-skydark-text">
                  {!ev.all_day && timeLabel && (
                    <span className="text-xs font-semibold tabular-nums text-skydark-text-secondary">
                      {timeLabel.split(" – ")[0]} ·{" "}
                    </span>
                  )}
                  {ev.title}
                </span>
              </button>
            );
          })
        )}
      </div>

      {overflowCount > 0 && (
        <button
          type="button"
          data-compact
          onClick={(e) => {
            e.stopPropagation();
            onOpenDay(dayKey);
          }}
          aria-label={`Show all ${dayEvents.length} events on ${dayLabel}`}
          className="month-view-all-row mx-1.5 mb-1.5 flex h-7 shrink-0 flex-none items-center justify-center rounded-lg bg-skydark-surface-muted px-2 text-xs font-semibold text-skydark-text-secondary transition-colors hover:bg-skydark-surface-hover hover:text-skydark-text focus:outline-none focus-visible:ring-2 focus-visible:ring-skydark-accent"
        >
          View all {dayEvents.length}
        </button>
      )}
    </div>
  );
}

export default function MonthView({
  currentDate,
  events,
  familyMembers,
  remoteCalendarColors,
  onDateClick,
  onEventClick,
  weeks = 4,
}: MonthViewProps) {
  const weekStart = startOfWeek(currentDate);
  const weekStartTs = weekStart.getTime();
  const totalDays = weeks * 7;
  const focusMonth = addDays(weekStart, Math.floor(totalDays / 2));
  const [dayModalKey, setDayModalKey] = useState<string | null>(null);
  const isPhone = useIsPhone();
  const days = useMemo(
    () => Array.from({ length: totalDays }, (_, i) => addDays(new Date(weekStartTs), i)),
    [weekStartTs, totalDays],
  );

  // Group events into a day -> events[] map once per render instead of scanning
  // the full event list for every cell.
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
            className="rounded-lg bg-skydark-surface-muted py-1.5 text-center text-xs font-semibold uppercase tracking-wide text-skydark-text-secondary"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Month grid that fills the available height; each day scrolls internally */}
      <div
        className={`grid min-h-0 flex-1 grid-cols-7 gap-1 sm:gap-2 ${weeks === 6 ? "grid-rows-6" : "grid-rows-4"}`}
      >
        {days.map((d) => {
          const dayKey = format(d, "yyyy-MM-dd");
          const dayEvents = eventsByDay.get(dayKey) ?? [];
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
                } ${isCurrentMonth ? "" : "opacity-50"}`}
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
                  <span className="text-xs font-semibold leading-none text-skydark-text-secondary">
                    +{dayEvents.length - MAX_PHONE_DOTS}
                  </span>
                )}
              </button>
            );
          }

          return (
            <MonthDayCell
              key={dayKey}
              d={d}
              dayEvents={dayEvents}
              familyMembers={familyMembers}
              remoteCalendarColors={remoteCalendarColors}
              focusMonth={focusMonth}
              onDateClick={onDateClick}
              onEventClick={onEventClick}
              onOpenDay={setDayModalKey}
            />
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
