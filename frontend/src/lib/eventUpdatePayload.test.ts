import { describe, expect, it } from "vitest";
import { buildEventUpdatePayload } from "./eventUpdatePayload";

describe("buildEventUpdatePayload", () => {
  it("sends null end_time and empty strings when fields were cleared", () => {
    const payload = buildEventUpdatePayload("e1", {
      title: "Dentist",
      start_time: "2026-12-18T09:00:00",
      end_time: undefined,
      all_day: false,
      description: undefined,
      location: undefined,
      calendar_id: ["1"],
    });
    expect(payload).toEqual({
      event_id: "e1",
      title: "Dentist",
      start_time: new Date("2026-12-18T09:00:00").toISOString(),
      end_time: null,
      all_day: false,
      description: "",
      location: "",
      calendar_ids: ["1"],
    });
  });

  it("keeps end_time/description/location when provided", () => {
    const payload = buildEventUpdatePayload("e2", {
      title: "Sync",
      start_time: "2026-12-18T09:00:00",
      end_time: "2026-12-18T10:00:00",
      description: "Notes",
      location: "Room 1",
      calendar_id: ["2"],
    });
    expect(payload.end_time).toBe(new Date("2026-12-18T10:00:00").toISOString());
    expect(payload.description).toBe("Notes");
    expect(payload.location).toBe("Room 1");
    expect(payload.calendar_ids).toEqual(["2"]);
  });
});
