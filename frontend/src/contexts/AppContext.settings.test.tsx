import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Connection } from "home-assistant-js-websocket";
import { AppProvider, useAppContext } from "./AppContext";
import { SkydarkDataContext } from "./SkydarkDataContext";
import type { SkydarkDataState } from "../hooks/useSkydarkData";

const apiMocks = vi.hoisted(() => ({
  saveAppSettings: vi.fn(async (_conn: unknown, _settings: unknown) => ({ success: true })),
}));

vi.mock("../lib/skyDarkApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/skyDarkApi")>("../lib/skyDarkApi");
  return {
    ...actual,
    saveAppSettings: apiMocks.saveAppSettings,
  };
});

function fakeConnection(): Connection {
  return { sendMessagePromise: vi.fn(async () => ({})) } as unknown as Connection;
}

interface SkydarkContextValue {
  data: SkydarkDataState;
  refetch: () => Promise<void>;
  refetchEvents: (startDate?: string, endDate?: string) => Promise<void>;
  refetchLists: () => Promise<void>;
}

function makeValue(overrides: Partial<SkydarkDataState>): SkydarkContextValue {
  const data: SkydarkDataState = {
    connection: null,
    events: [],
    tasks: [],
    lists: [],
    listItems: {},
    familyMembers: [],
    config: null,
    appSettings: null,
    pointsByMember: {},
    rewards: [],
    loading: false,
    error: null,
    warning: null,
    ...overrides,
  };
  return {
    data,
    refetch: vi.fn(async () => {}),
    refetchEvents: vi.fn(async () => {}),
    refetchLists: vi.fn(async () => {}),
  };
}

function SettingsProbe() {
  const { settings, setSettings } = useAppContext();
  return (
    <div>
      <span data-testid="family-name">{settings.familyName}</span>
      <button type="button" onClick={() => setSettings({ familyName: "SkyDark" })}>
        edit
      </button>
    </div>
  );
}

function renderApp(value: SkydarkContextValue) {
  return render(
    <SkydarkDataContext.Provider value={value}>
      <AppProvider>
        <SettingsProbe />
      </AppProvider>
    </SkydarkDataContext.Provider>,
  );
}

describe("AppContext settings save guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("does not save defaults when settings have not been seeded yet", () => {
    vi.useFakeTimers();
    try {
      renderApp(makeValue({ connection: fakeConnection(), appSettings: null }));

      act(() => {
        vi.advanceTimersByTime(1500);
      });

      expect(apiMocks.saveAppSettings).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves an edit once settings are seeded from server data", () => {
    vi.useFakeTimers();
    try {
      renderApp(
        makeValue({
          connection: fakeConnection(),
          config: { family_name: "Smith" },
          appSettings: { familyName: "Smith" },
        }),
      );

      expect(screen.getByTestId("family-name").textContent).toBe("Smith");

      fireEvent.click(screen.getByRole("button", { name: "edit" }));

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(apiMocks.saveAppSettings).toHaveBeenCalledTimes(1);
      const payload = apiMocks.saveAppSettings.mock.calls[0][1] as unknown as Record<string, unknown>;
      expect(payload.familyName).toBe("SkyDark");
    } finally {
      vi.useRealTimers();
    }
  });
});
