import type { CalendarEvent } from "../types/calendar";

export interface EventUpdatePayload {
  event_id: string;
  title?: string;
  start_time?: string;
  /** null clears the end time on the backend (undefined means "not provided"). */
  end_time?: string | null;
  all_day?: boolean;
  description?: string;
  location?: string;
  calendar_ids?: string[];
}

/** Convert a datetime string to ISO, or null when empty/invalid. */
export function toIsoOrNull(value: string | undefined | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Build the update_event service payload from an EventModal save.
 * Always sends end_time (null when cleared) and empty description/location
 * strings when those fields were cleared, so edits can remove values.
 */
export function buildEventUpdatePayload(
  eventId: string,
  data: Partial<CalendarEvent>,
): EventUpdatePayload {
  const payload: EventUpdatePayload = { event_id: eventId };
  if (data.title !== undefined) payload.title = data.title;
  if (data.start_time !== undefined) {
    const startIso = toIsoOrNull(data.start_time);
    if (startIso) payload.start_time = startIso;
  }
  payload.end_time = toIsoOrNull(data.end_time);
  if (data.all_day !== undefined) payload.all_day = data.all_day;
  if ("description" in data) payload.description = data.description ?? "";
  if ("location" in data) payload.location = data.location ?? "";
  const calendarIds = Array.isArray(data.calendar_id)
    ? data.calendar_id
    : data.calendar_id
      ? [data.calendar_id]
      : undefined;
  if (calendarIds) payload.calendar_ids = calendarIds;
  return payload;
}
