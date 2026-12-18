import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { routerFutureFlags } from "../lib/routerFutureFlags";
import { AppProvider } from "../contexts/AppContext";
import { SkydarkDataContext } from "../contexts/SkydarkDataContext";
import { buildDemoSkydarkState } from "../dev/demoSkydarkData";
import { WeatherProvider, useWeatherData } from "./useWeeklyWeather";

const OPEN_METEO_FIXTURE = {
  current: {
    temperature_2m: 70,
    weather_code: 0,
    relative_humidity_2m: 50,
    wind_speed_10m: 5,
    wind_direction_10m: 180,
    apparent_temperature: 68,
    visibility: 16093.4,
  },
  daily: {
    time: ["2026-04-22", "2026-04-23"],
    temperature_2m_max: [75, 76],
    temperature_2m_min: [60, 61],
    precipitation_probability_max: [10, 5],
    precipitation_sum: [0, 0],
    wind_speed_10m_max: [8, 7],
    wind_direction_10m_dominant: [200, 190],
    weather_code: [1, 2],
    sunrise: ["2026-04-22T06:42:00", "2026-04-23T06:43:00"],
    sunset: ["2026-04-22T19:18:00", "2026-04-23T19:19:00"],
  },
};

function stubGeolocation(mode: "grant" | "deny") {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition(
        success: (pos: { coords: { latitude: number; longitude: number } }) => void,
        error?: (err: { code: number }) => void,
      ) {
        if (mode === "grant") {
          success({ coords: { latitude: 40.1, longitude: -75.2 } });
        } else {
          error?.({ code: 1 });
        }
      },
    },
  });
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter future={routerFutureFlags}>
      <SkydarkDataContext.Provider
        value={{
          data: buildDemoSkydarkState(),
          refetch: vi.fn(),
          refetchEvents: vi.fn(),
          refetchLists: vi.fn(),
        }}
      >
        <AppProvider>
          <WeatherProvider>{children}</WeatherProvider>
        </AppProvider>
      </SkydarkDataContext.Provider>
    </MemoryRouter>
  );
}

describe("useWeatherData", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("keeps last-good data when a later refresh fails", async () => {
    stubGeolocation("grant");
    let call = 0;
    const fetchMock = vi.fn().mockImplementation(() => {
      call += 1;
      if (call === 1) {
        return Promise.resolve({ ok: true, json: async () => OPEN_METEO_FIXTURE } as Response);
      }
      return Promise.reject(new Error("network down"));
    });
    global.fetch = fetchMock;

    const { result } = renderHook(() => useWeatherData(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.available).toBe(true));
    expect(result.current.current?.temperature).toBe(70);

    act(() => result.current.refresh());

    await waitFor(() => expect(result.current.error).not.toBeNull());
    // Last-good data stays on screen instead of blanking.
    expect(result.current.available).toBe(true);
    expect(result.current.current?.temperature).toBe(70);
  });

  it("shows unavailable instead of fake NYC when there is no ZIP and geolocation is denied", async () => {
    stubGeolocation("deny");
    const fetchMock = vi.fn();
    global.fetch = fetchMock;

    const { result } = renderHook(() => useWeatherData(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.initialFetchComplete).toBe(true));
    expect(result.current.available).toBe(false);
    expect(result.current.current).toBeNull();
    expect(result.current.error).not.toBeNull();
    // It must not fabricate a forecast from a fallback city.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries failed fetches with exponential backoff", async () => {
    vi.useFakeTimers();
    stubGeolocation("grant");
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    global.fetch = fetchMock;

    const { result } = renderHook(() => useWeatherData(), { wrapper: Wrapper });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.available).toBe(false);

    // First backoff delay: 15s.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Second backoff delay: 15s * 1.5 = 22.5s.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(22_500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not schedule retries when the location is unavailable", async () => {
    vi.useFakeTimers();
    stubGeolocation("deny");
    const fetchMock = vi.fn();
    global.fetch = fetchMock;

    const { result } = renderHook(() => useWeatherData(), { wrapper: Wrapper });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.available).toBe(false);
    expect(result.current.error).toBe("No weather location available");
    expect(fetchMock).not.toHaveBeenCalled();
    // Non-retryable: no backoff timer should be pending.
    expect(vi.getTimerCount()).toBe(0);
  });
});
