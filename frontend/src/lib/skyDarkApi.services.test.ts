import { describe, expect, it, vi } from "vitest";
import type { Connection } from "home-assistant-js-websocket";
import {
  fetchTasks,
  saveWeatherBackgroundWS,
  serviceDeleteEvent,
  serviceSetListItemCompleted,
  serviceUncompleteTask,
  serviceUpdateEvent,
} from "./skyDarkApi";

function fakeConn() {
  const sendMessagePromise = vi.fn(async (_msg: unknown): Promise<unknown> => ({}));
  // SAFETY: skyDarkApi only calls connection.sendMessagePromise for these WS commands.
  const conn = { sendMessagePromise } as unknown as Connection;
  return { conn, sendMessagePromise };
}

function lastServiceCall(calls: unknown[][]): Record<string, unknown> {
  return calls.at(-1)?.[0] as Record<string, unknown>;
}

describe("SkyDark mutation API wrappers", () => {
  it("calls update_event with the event payload", async () => {
    const { conn, sendMessagePromise } = fakeConn();
    await serviceUpdateEvent(conn, { event_id: "e1", title: "Updated" });
    const msg = lastServiceCall(sendMessagePromise.mock.calls);
    expect(msg.type).toBe("call_service");
    expect(msg.domain).toBe("skydark_calendar");
    expect(msg.service).toBe("update_event");
    expect(msg.service_data).toEqual({ event_id: "e1", title: "Updated" });
  });

  it("calls delete_event", async () => {
    const { conn, sendMessagePromise } = fakeConn();
    await serviceDeleteEvent(conn, "e1");
    const msg = lastServiceCall(sendMessagePromise.mock.calls);
    expect(msg.service).toBe("delete_event");
    expect(msg.service_data).toEqual({ event_id: "e1" });
  });

  it("calls uncomplete_task", async () => {
    const { conn, sendMessagePromise } = fakeConn();
    await serviceUncompleteTask(conn, "t1");
    const msg = lastServiceCall(sendMessagePromise.mock.calls);
    expect(msg.service).toBe("uncomplete_task");
    expect(msg.service_data).toEqual({ task_id: "t1" });
  });

  it("persists explicit list item completed state", async () => {
    const { conn, sendMessagePromise } = fakeConn();
    await serviceSetListItemCompleted(conn, "i1", true);
    const msg = lastServiceCall(sendMessagePromise.mock.calls);
    expect(msg.service).toBe("set_list_item_completed");
    expect(msg.service_data).toEqual({ item_id: "i1", completed: true });
  });

  it("rejects WebSocket requests that hang past the timeout", async () => {
    vi.useFakeTimers();
    try {
      const sendMessagePromise = vi.fn(() => new Promise(() => {}));
      // SAFETY: fetchTasks only calls connection.sendMessagePromise.
      const conn = { sendMessagePromise } as unknown as Connection;
      const assertion = expect(fetchTasks(conn)).rejects.toThrow("timed out");
      await vi.advanceTimersByTimeAsync(20_000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("uploads weather background via WS and returns its URL", async () => {
    const { conn, sendMessagePromise } = fakeConn();
    sendMessagePromise.mockResolvedValueOnce({
      url: "media-source://media_source/local/Calendar%20Images/bg.png",
    });
    const res = await saveWeatherBackgroundWS(
      conn,
      "data:image/png;base64,AAA",
      "media-source://media_source/local/Calendar%20Images/old.png",
    );
    expect(res.url).toContain("media-source://");
    expect(sendMessagePromise.mock.calls[0][0]).toMatchObject({
      type: "skydark_calendar/save_weather_background",
      data_url: "data:image/png;base64,AAA",
      previous_url: "media-source://media_source/local/Calendar%20Images/old.png",
    });
  });
});
