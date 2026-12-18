import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { routerFutureFlags } from "../lib/routerFutureFlags";
import type { Connection } from "home-assistant-js-websocket";
import { AppProvider } from "../contexts/AppContext";
import { WeatherProvider } from "../hooks/useWeeklyWeather";
import { SkydarkDataContext } from "../contexts/SkydarkDataContext";
import type { SkydarkDataState } from "../hooks/useSkydarkData";
import { buildDemoSkydarkState } from "../dev/demoSkydarkData";
import PhotosView from "./PhotosView";

const apiMocks = vi.hoisted(() => ({
  fetchPhotos: vi.fn(),
  resolveMediaUrl: vi.fn(),
  loadHaImageAsBlobUrl: vi.fn(),
}));

vi.mock("../lib/skyDarkApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/skyDarkApi")>("../lib/skyDarkApi");
  return {
    ...actual,
    fetchPhotos: apiMocks.fetchPhotos,
    resolveMediaUrl: apiMocks.resolveMediaUrl,
  };
});

vi.mock("../lib/loadHaImageBlob", () => ({
  loadHaImageAsBlobUrl: apiMocks.loadHaImageAsBlobUrl,
}));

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

function renderPhotosWithConn() {
  const data: SkydarkDataState = {
    ...buildDemoSkydarkState(),
    connection: {} as unknown as Connection,
  };
  const skydarkValue = {
    data,
    refetch: vi.fn(),
    refetchEvents: vi.fn(),
    refetchLists: vi.fn(),
  };
  return render(
    <MemoryRouter future={routerFutureFlags} initialEntries={["/photos"]}>
      <SkydarkDataContext.Provider value={skydarkValue}>
        <AppProvider>
          <WeatherProvider>
            <Routes>
              <Route path="/photos" element={<PhotosView />} />
            </Routes>
          </WeatherProvider>
        </AppProvider>
      </SkydarkDataContext.Provider>
    </MemoryRouter>
  );
}

describe("PhotosView blob URL cleanup", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => OPEN_METEO_FIXTURE,
    } as Response);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.clearAllMocks();
    // Restore the stubbed revoke implementation.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (URL as any).revokeObjectURL;
  });

  it("revokes a fallback blob URL on unmount", async () => {
    const revokeSpy = vi.fn();
    // jsdom does not implement URL.revokeObjectURL; stub it so cleanup is observable.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (URL as any).revokeObjectURL = revokeSpy;

    apiMocks.fetchPhotos.mockResolvedValue({
      photos: [
        {
          id: "p1",
          file_path: "/media/local/abc.jpg",
          caption: "",
        },
      ],
    });
    apiMocks.resolveMediaUrl.mockResolvedValue(
      "http://localhost:3000/media/local/abc.jpg?access_token=abc"
    );
    apiMocks.loadHaImageAsBlobUrl.mockResolvedValue("blob:mock-1");

    const { unmount } = renderPhotosWithConn();

    const img = await waitFor(() => screen.getByRole("img", { name: /photo/i }));
    fireEvent.error(img);

    await waitFor(() => expect(apiMocks.loadHaImageAsBlobUrl).toHaveBeenCalled());

    unmount();

    expect(revokeSpy).toHaveBeenCalledWith("blob:mock-1");
  });
});
