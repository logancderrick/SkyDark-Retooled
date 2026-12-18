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

  it("keeps fulfilled data and surfaces an error when one fetch rejects", async () => {
    apiMocks.fetchRewards.mockRejectedValueOnce(new Error("boom"));
    const seen: SkydarkDataState[] = [];
    render(<Probe onData={(d) => seen.push(d)} />);

    await waitFor(() => {
      expect(seen.at(-1)?.loading).toBe(false);
    });

    const latest = seen.at(-1) as SkydarkDataState;
    expect(latest.appSettings).toEqual({ familyName: "Smith" });
    expect(latest.error).not.toBeNull();
    expect(latest.connection).not.toBeNull();
  });
});
