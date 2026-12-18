import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import type { Connection } from "home-assistant-js-websocket";
import { useSkydarkData, type SkydarkDataState } from "./useSkydarkData";

const connectionMocks = vi.hoisted(() => ({
  getHAConnection: vi.fn(async () => ({}) as Connection),
  clearHAConnection: vi.fn(),
}));

vi.mock("../lib/haConnection", () => ({
  getHAConnection: connectionMocks.getHAConnection,
  clearHAConnection: connectionMocks.clearHAConnection,
}));

const apiMocks = vi.hoisted(() => ({
  fetchEvents: vi.fn(async () => ({ events: [] })),
  fetchTasks: vi.fn(async () => ({ tasks: [] })),
  fetchLists: vi.fn(async () => ({ lists: [], list_items: {} })),
  fetchFamilyMembers: vi.fn(async () => ({ family_members: [] })),
  fetchConfig: vi.fn(async () => ({ config: { family_name: "Smith" } })),
  fetchAppSettings: vi.fn(async () => ({ settings: { familyName: "Smith" } })),
  fetchPoints: vi.fn(async () => ({ points_by_member: {} })),
  fetchRewards: vi.fn(async () => ({ rewards: [] })),
}));

vi.mock("../lib/skyDarkApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/skyDarkApi")>("../lib/skyDarkApi");
  return {
    ...actual,
    fetchEvents: apiMocks.fetchEvents,
    fetchTasks: apiMocks.fetchTasks,
    fetchLists: apiMocks.fetchLists,
    fetchFamilyMembers: apiMocks.fetchFamilyMembers,
    fetchConfig: apiMocks.fetchConfig,
    fetchAppSettings: apiMocks.fetchAppSettings,
    fetchPoints: apiMocks.fetchPoints,
    fetchRewards: apiMocks.fetchRewards,
  };
});

function Probe({ onData }: { onData: (data: SkydarkDataState) => void }) {
  const { data } = useSkydarkData();
  useEffect(() => {
    onData(data);
  }, [data, onData]);
  return null;
}

describe("useSkydarkData load()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("surfaces a warning (not a hard error) and keeps the connection when one fetch rejects", async () => {
    apiMocks.fetchRewards.mockRejectedValueOnce(new Error("boom"));
    const seen: SkydarkDataState[] = [];
    render(<Probe onData={(d) => seen.push(d)} />);

    await waitFor(() => {
      expect(seen.at(-1)?.loading).toBe(false);
    });

    const latest = seen.at(-1) as SkydarkDataState;
    expect(latest.appSettings).toEqual({ familyName: "Smith" });
    expect(latest.warning).not.toBeNull();
    expect(latest.error).toBeNull();
    expect(latest.connection).not.toBeNull();
    expect(connectionMocks.clearHAConnection).not.toHaveBeenCalled();
  });

  it("sets a hard error when the connection fails", async () => {
    connectionMocks.getHAConnection.mockRejectedValueOnce(new Error("auth failed"));
    const seen: SkydarkDataState[] = [];
    render(<Probe onData={(d) => seen.push(d)} />);

    await waitFor(() => {
      expect(seen.at(-1)?.loading).toBe(false);
    });

    const latest = seen.at(-1) as SkydarkDataState;
    expect(latest.error).toBe("auth failed");
    expect(latest.warning).toBeNull();
  });

  it("treats zero successful fetches as a hard error", async () => {
    apiMocks.fetchEvents.mockRejectedValueOnce(new Error("events down"));
    apiMocks.fetchTasks.mockRejectedValueOnce(new Error("tasks down"));
    apiMocks.fetchLists.mockRejectedValueOnce(new Error("lists down"));
    apiMocks.fetchFamilyMembers.mockRejectedValueOnce(new Error("family down"));
    apiMocks.fetchConfig.mockRejectedValueOnce(new Error("config down"));
    apiMocks.fetchAppSettings.mockRejectedValueOnce(new Error("settings down"));
    apiMocks.fetchPoints.mockRejectedValueOnce(new Error("points down"));
    apiMocks.fetchRewards.mockRejectedValueOnce(new Error("rewards down"));
    const seen: SkydarkDataState[] = [];
    render(<Probe onData={(d) => seen.push(d)} />);

    await waitFor(() => {
      expect(seen.at(-1)?.loading).toBe(false);
    });

    const latest = seen.at(-1) as SkydarkDataState;
    expect(latest.error).not.toBeNull();
    expect(latest.warning).toBeNull();
  });
});
