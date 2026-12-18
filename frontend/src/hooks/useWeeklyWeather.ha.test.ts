import { describe, expect, it } from "vitest";
import { mapHaWeather } from "./useWeeklyWeather";

// Trimmed real payload from the live HA instance (weather.forecast_home, HA 2026.4 / met integration).
// Note: forecast items omit unit fields; units live on the weather entity's state attributes.
const liveForecast = [
  {
    condition: "clear-night",
    datetime: "2026-12-17T18:00:00+00:00",
    wind_bearing: 20.1,
    temperature: 52,
    templow: 41,
    wind_speed: 4.47,
    precipitation: 0.0,
    humidity: 55,
  },
  {
    condition: "partlycloudy",
    datetime: "2026-12-18T18:00:00+00:00",
    wind_bearing: 180,
    temperature: 61.2,
    templow: 43.7,
    wind_speed: 8.1,
    precipitation: 0.5,
    humidity: 60,
  },
];

const liveAttrs = {
  temperature: 52,
  temperature_unit: "°F",
  humidity: 55,
  wind_speed: 2.92,
  wind_speed_unit: "mph",
  wind_bearing: 20,
  precipitation_unit: "in",
  visibility_unit: "mi",
  friendly_name: "Home",
};

describe("mapHaWeather (live HA payload shape)", () => {
  it("maps current conditions and converts units using entity attributes", () => {
    const parsed = mapHaWeather(liveForecast, liveAttrs, "clear-night");
    expect(parsed.current).toEqual({
      temperature: 52,
      condition: "sunny",
      humidity: 55,
      windMph: 3,
      windDirectionDeg: 20,
    });
    expect(parsed.weekly).toHaveLength(2);
    expect(parsed.weekly[0]).toMatchObject({
      tempMax: 52,
      tempMin: 41,
      precipitationIn: 0,
      windMph: 4,
      condition: "sunny",
    });
    // precipitation_unit "in" must not be divided by 25.4; Fahrenheit stays Fahrenheit.
    expect(parsed.weekly[1]).toMatchObject({
      tempMax: 61,
      tempMin: 44,
      precipitationIn: 0.5,
      windMph: 8,
      condition: "partly-cloudy",
    });
  });

  it("does not treat an unavailable weather state as a condition", () => {
    const parsed = mapHaWeather(liveForecast.slice(0, 1), liveAttrs, "unavailable");
    expect(parsed.current).toBeNull();
    expect(parsed.weekly).toHaveLength(1);
  });

  it("converts Celsius / mm / km/h payloads to imperial", () => {
    const parsed = mapHaWeather(
      [
        {
          datetime: "2026-12-18T12:00:00+00:00",
          condition: "rainy",
          temperature: 10,
          templow: 0,
          wind_speed: 16,
          precipitation: 25.4,
        },
      ],
      {
        temperature_unit: "°C",
        wind_speed_unit: "km/h",
        precipitation_unit: "mm",
        temperature: 20,
        wind_speed: 16,
      },
      "rainy",
    );
    expect(parsed.current?.temperature).toBe(68);
    expect(parsed.current?.windMph).toBe(10);
    expect(parsed.weekly[0]).toMatchObject({
      tempMax: 50,
      tempMin: 32,
      windMph: 10,
      precipitationIn: 1,
      condition: "rain",
    });
  });
});
