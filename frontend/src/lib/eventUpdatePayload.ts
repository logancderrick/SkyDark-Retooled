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
    payload.start_time = new Date(data.start_time).toISOString();
  }
  payload.end_time = data.end_time ? new Date(data.end_time).toISOString() : null;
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
