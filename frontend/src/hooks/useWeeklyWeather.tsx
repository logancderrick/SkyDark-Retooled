import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { callService, getStates, type Connection } from "home-assistant-js-websocket";
import { useAppContext } from "../contexts/AppContext";
import { useSkydarkDataContext } from "../contexts/SkydarkDataContext";
import {
  getSkydarkDemoWeatherEnvOverride,
  isSkydarkDemo,
  parseSkydarkDemoWeatherToken,
  type SkydarkDemoWeatherToken,
} from "../lib/demoMode";

function ymd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export interface WeeklyDay {
  dayLabel: string;
  /** Local forecast date (YYYY-MM-DD) when known. */
  date?: string;
  tempMin: number;
  tempMax: number;
  /** Probability of precipitation 0–100 (max for the day). */
  precipitation: number;
  /** Total precipitation in inches for the day. */
  precipitationIn?: number;
  /** Max wind gust/speed in mph for the day. */
  windMph?: number;
  /** Dominant wind direction in degrees (meteorological). */
  windDirectionDeg?: number;
  /** ISO timestamp for sunrise on the local day. */
  sunriseIso?: string;
  /** ISO timestamp for sunset on the local day. */
  sunsetIso?: string;
  condition: "sunny" | "cloudy" | "rain" | "snow" | "partly-cloudy";
}

export interface CurrentWeather {
  temperature: number;
  condition: WeeklyDay["condition"];
  /** Relative humidity 0–100 when provided by the API. */
  humidity?: number;
  /** Wind speed in mph when provided by the API. */
  windMph?: number;
  /** Wind direction in degrees (meteorological). */
  windDirectionDeg?: number;
  /** Apparent (feels-like) temperature in °F. */
  apparentTemperature?: number;
  /** Visibility in miles. */
  visibilityMiles?: number;
}

interface WeatherData {
  current: CurrentWeather | null;
  weekly: WeeklyDay[];
}

export type WeatherSource = "ha" | "open-meteo" | "demo" | "none";

export interface WeatherDataWithMeta extends WeatherData {
  locationLabel: string | null;
  refreshing: boolean;
  refresh: () => void;
  /** True after the first weather request finishes (success or failure). */
  initialFetchComplete: boolean;
  /** True only when real (or demo) data was returned; false means show "unavailable", never mock numbers. */
  available: boolean;
  source: WeatherSource;
  error: string | null;
}

/** Map condition to a short display icon (emoji for no extra deps). */
export function getWeatherIcon(condition: WeeklyDay["condition"]): string {
  switch (condition) {
    case "sunny":
      return "☀️";
    case "partly-cloudy":
      return "⛅";
    case "cloudy":
      return "☁️";
    case "rain":
      return "🌧️";
    case "snow":
      return "❄️";
    default:
      return "☀️";
  }
}

const ALLOWED_HOSTS = new Set([
  "api.open-meteo.com",
  "geocoding-api.open-meteo.com",
  "api.zippopotam.us",
]);

const WEATHER_REFRESH_MS = 30 * 60 * 1000;
const WEATHER_RETRY_BASE_MS = 15_000;
const WEATHER_RETRY_MAX_MS = 60_000;
const WEATHER_RETRY_BACKOFF = 1.5;
const WEATHER_HIDDEN_CHECK_MS = 30_000;

/** Non-transient: no ZIP configured and geolocation is denied/unavailable. */
export class WeatherLocationError extends Error {
  constructor() {
    super("No weather location available");
    this.name = "WeatherLocationError";
  }
}

function mapWeatherCode(code: number | undefined): WeeklyDay["condition"] {
  if (typeof code !== "number") return "sunny";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    return "rain";
  }
  if ([1, 2].includes(code)) return "partly-cloudy";
  if (code === 3 || [45, 48].includes(code)) return "cloudy";
  return "sunny";
}

/** Mock 9-day forecast when no HA weather entity (matches improved card). */
function buildMockWeeklyForecast(): WeeklyDay[] {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = new Date();
  const conditions: WeeklyDay["condition"][] = [
    "sunny",
    "partly-cloudy",
    "cloudy",
    "rain",
    "snow",
    "partly-cloudy",
    "sunny",
    "cloudy",
    "partly-cloudy",
  ];
  const precipIns = [0.32, 0.37, 0, 0, 0, 0, 0, 0.12, 0.04];
  const winds = [3, 6, 8, 2, 5, 6, 6, 10, 4];
  const windDirs = [200, 240, 90, 60, 180, 220, 160, 300, 350];
  return Array.from({ length: 9 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const dayOfWeek = d.getDay();
    const isToday = i === 0;
    const sunrise = new Date(d);
    sunrise.setHours(6, 42, 0, 0);
    const sunset = new Date(d);
    sunset.setHours(19, 18, 0, 0);
    return {
      dayLabel: isToday ? "Today" : dayNames[dayOfWeek],
      date: ymd(d),
      tempMin: 38 + (i % 5) * 2,
      tempMax: 58 + (i % 4) * 3,
      precipitation: [0, 10, 30, 60, 0, 20, 5, 25, 8][i],
      precipitationIn: precipIns[i],
      windMph: winds[i],
      windDirectionDeg: windDirs[i],
      sunriseIso: sunrise.toISOString(),
      sunsetIso: sunset.toISOString(),
      condition: conditions[i % conditions.length],
    };
  });
}

/** Resolves to the device location, or null when geolocation is denied/unavailable. */
function getCurrentPosition(): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
      },
      () => resolve(null),
      { timeout: 7000 }
    );
  });
}

function normalizeUsZip(rawZip: string | undefined): string | null {
  if (!rawZip) return null;
  const cleaned = rawZip.trim();
  // Accept both 5-digit ZIP and ZIP+4 (with or without hyphen),
  // then normalize to the 5-digit base ZIP for lookup.
  const normalized = cleaned.replace(/\s+/g, "");
  const fiveDigit = normalized.match(/^(\d{5})(?:-\d{4}|\d{4})?$/);
  return fiveDigit ? fiveDigit[1] : null;
}

async function getCoordsFromZippopotam(
  zip: string
): Promise<{ lat: number; lon: number; locationLabel: string | null } | null> {
  try {
    const response = await fetch(`https://api.zippopotam.us/us/${zip}`);
    if (!response.ok) return null;
    const json = (await response.json()) as {
      places?: Array<{
        latitude?: string;
        longitude?: string;
        "place name"?: string;
        "state abbreviation"?: string;
      }>;
    };
    const firstPlace = json.places?.[0];
    if (!firstPlace?.latitude || !firstPlace?.longitude) return null;
    const lat = Number.parseFloat(firstPlace.latitude);
    const lon = Number.parseFloat(firstPlace.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
    const city = firstPlace["place name"]?.trim();
    const state = firstPlace["state abbreviation"]?.trim();
    const locationLabel = city && state ? `${city}, ${state}` : null;
    return { lat, lon, locationLabel };
  } catch {
    return null;
  }
}

async function getCoordsFromOpenMeteoGeocoding(
  zip: string
): Promise<{ lat: number; lon: number; locationLabel: string | null } | null> {
  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", zip);
    url.searchParams.set("count", "1");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");
    url.searchParams.set("countryCode", "US");
    if (!ALLOWED_HOSTS.has(url.host)) return null;
    const response = await fetch(url);
    if (!response.ok) return null;
    const json = (await response.json()) as {
      results?: Array<{
        latitude?: number;
        longitude?: number;
        name?: string;
        admin1?: string;
      }>;
    };
    const first = json.results?.[0];
    if (typeof first?.latitude !== "number" || typeof first?.longitude !== "number") return null;
    const city = first.name?.trim();
    const state = first.admin1?.trim();
    const locationLabel = city && state ? `${city}, ${state}` : city ?? null;
    return {
      lat: first.latitude,
      lon: first.longitude,
      locationLabel,
    };
  } catch {
    return null;
  }
}

async function getCoordsFromZip(
  zip: string
): Promise<{ lat: number; lon: number; locationLabel: string | null } | null> {
  const primary = await getCoordsFromZippopotam(zip);
  if (primary) return primary;
  return getCoordsFromOpenMeteoGeocoding(zip);
}

function forecastFromOpenMeteo(payload: {
  current?: {
    temperature_2m?: number;
    weather_code?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    apparent_temperature?: number;
    visibility?: number;
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    precipitation_sum?: number[];
    wind_speed_10m_max?: number[];
    wind_direction_10m_dominant?: number[];
    weather_code?: number[];
    sunrise?: string[];
    sunset?: string[];
  };
}): WeatherData | null {
  if (!payload.daily) return null;

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dates = payload.daily.time ?? [];
  const maxTemps = payload.daily.temperature_2m_max ?? [];
  const minTemps = payload.daily.temperature_2m_min ?? [];
  const precipProb = payload.daily.precipitation_probability_max ?? [];
  const precipSum = payload.daily.precipitation_sum ?? [];
  const windMaxs = payload.daily.wind_speed_10m_max ?? [];
  const windDirs = payload.daily.wind_direction_10m_dominant ?? [];
  const weatherCodes = payload.daily.weather_code ?? [];
  const sunrises = payload.daily.sunrise ?? [];
  const sunsets = payload.daily.sunset ?? [];
  const weekly: WeeklyDay[] = [];
  const dayCount = Math.min(dates.length, 9);
  for (let i = 0; i < dayCount; i++) {
    const date = new Date(`${dates[i]}T00:00:00`);
    const isToday = i === 0;
    weekly.push({
      dayLabel: isToday ? "Today" : dayNames[date.getDay()],
      date: ymd(date),
      tempMin: Math.round(minTemps[i] ?? 0),
      tempMax: Math.round(maxTemps[i] ?? 0),
      precipitation: Math.round(precipProb[i] ?? 0),
      ...(typeof precipSum[i] === "number"
        ? { precipitationIn: Math.round((precipSum[i] ?? 0) * 100) / 100 }
        : {}),
      ...(typeof windMaxs[i] === "number"
        ? { windMph: Math.round(windMaxs[i] ?? 0) }
        : {}),
      ...(typeof windDirs[i] === "number"
        ? { windDirectionDeg: Math.round(windDirs[i] ?? 0) }
        : {}),
      ...(typeof sunrises[i] === "string" ? { sunriseIso: sunrises[i] } : {}),
      ...(typeof sunsets[i] === "string" ? { sunsetIso: sunsets[i] } : {}),
      condition: mapWeatherCode(weatherCodes[i]),
    });
  }

  if (weekly.length === 0) return null;
  const current: CurrentWeather | null =
    typeof payload.current?.temperature_2m === "number"
      ? {
          temperature: Math.round(payload.current.temperature_2m),
          condition: mapWeatherCode(payload.current.weather_code),
          ...(typeof payload.current.relative_humidity_2m === "number"
            ? { humidity: Math.round(payload.current.relative_humidity_2m) }
            : {}),
          ...(typeof payload.current.wind_speed_10m === "number"
            ? { windMph: Math.round(payload.current.wind_speed_10m) }
            : {}),
          ...(typeof payload.current.wind_direction_10m === "number"
            ? { windDirectionDeg: Math.round(payload.current.wind_direction_10m) }
            : {}),
          ...(typeof payload.current.apparent_temperature === "number"
            ? { apparentTemperature: Math.round(payload.current.apparent_temperature) }
            : {}),
          ...(typeof payload.current.visibility === "number"
            ? {
                // Open-Meteo returns visibility in meters; convert to miles.
                visibilityMiles:
                  Math.round((payload.current.visibility / 1609.344) * 10) / 10,
              }
            : {}),
        }
      : null;

  return { current, weekly };
}

function resolveDemoWeatherOverride(search: string): SkydarkDemoWeatherToken | null {
  if (!isSkydarkDemo) return null;
  const qs = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(qs);
  const fromUrl =
    parseSkydarkDemoWeatherToken(params.get("demoWeather")) ??
    parseSkydarkDemoWeatherToken(params.get("weather"));
  return fromUrl ?? getSkydarkDemoWeatherEnvOverride();
}

function applyDemoWeatherCondition(
  data: WeatherData,
  condition: SkydarkDemoWeatherToken
): WeatherData {
  return {
    ...data,
    current: data.current
      ? { ...data.current, condition }
      : {
          temperature: data.weekly[0]?.tempMax ?? 72,
          condition,
        },
    weekly: data.weekly.map((d, i) => (i === 0 ? { ...d, condition } : d)),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

const HA_CONDITION_MAP: Record<string, WeeklyDay["condition"]> = {
  sunny: "sunny",
  "clear-night": "sunny",
  partlycloudy: "partly-cloudy",
  cloudy: "cloudy",
  fog: "cloudy",
  windy: "cloudy",
  exceptional: "cloudy",
  rainy: "rain",
  pouring: "rain",
  "lightning-rainy": "rain",
  lightning: "rain",
  hail: "rain",
  snowy: "snow",
  "snowy-rainy": "snow",
};

function mapHaCondition(raw: string | undefined): WeeklyDay["condition"] {
  if (!raw) return "partly-cloudy";
  return HA_CONDITION_MAP[raw.trim().toLowerCase()] ?? "partly-cloudy";
}

function toFahrenheit(value: number, unit: string | undefined): number {
  return unit && /^°?c/i.test(unit.trim()) ? (value * 9) / 5 + 32 : value;
}

function toMph(value: number, unit: string | undefined): number {
  const u = (unit ?? "").trim().toLowerCase();
  if (u.includes("km/h") || u === "kmh") return value * 0.621371;
  if (u === "m/s") return value * 2.23694;
  if (u === "kn" || u === "kt" || u.includes("knot")) return value * 1.15078;
  return value;
}

function toMiles(value: number, unit: string | undefined): number {
  const u = (unit ?? "").trim().toLowerCase();
  if (u === "km") return value * 0.621371;
  if (u === "m") return value / 1609.344;
  return value;
}

function toInches(value: number, unit: string | undefined): number {
  const u = (unit ?? "").trim().toLowerCase();
  if (u === "mm") return value / 25.4;
  if (u === "cm") return value / 2.54;
  return value; // HA default for US installs is inches; unknown units pass through.
}

function extractHaForecast(response: unknown, entityId: string): Record<string, unknown>[] {
  let container: unknown = response;
  if (isRecord(container) && isRecord(container[entityId])) {
    container = container[entityId];
  } else if (
    isRecord(container) &&
    isRecord(container.response) &&
    isRecord(container.response[entityId])
  ) {
    container = container.response[entityId];
  }
  const forecast = isRecord(container) ? container.forecast : undefined;
  if (!Array.isArray(forecast)) return [];
  return forecast.filter(isRecord);
}

/** Read current conditions + daily forecast from the configured HA weather entity. */
async function fetchHaWeather(
  conn: Connection,
  entityId: string,
): Promise<{ data: WeatherData; label: string | null } | null> {
  const [states, forecastResponse] = await Promise.all([
    getStates(conn),
    callService(
      conn,
      "weather",
      "get_forecasts",
      { entity_id: entityId, type: "daily" },
      undefined,
      true,
    ),
  ]);

  const stateObj = states.find((s) => s.entity_id === entityId);
  const forecastItems = extractHaForecast(forecastResponse, entityId);
  if (forecastItems.length === 0 && !stateObj) return null;

  const attrs = stateObj?.attributes ?? {};
  const parsed = mapHaWeather(forecastItems, attrs, asString(stateObj?.state));
  if (parsed.weekly.length === 0) return null;
  const friendlyName = asString(attrs.friendly_name) ?? null;
  return { data: parsed, label: friendlyName };
}

/**
 * Convert Home Assistant weather entity state attributes + forecast items into
 * SkyDark's weather shape. Exported for unit tests against recorded HA payloads.
 *
 * Live HA quirk (verified on HA 2026.4 / met integration): forecast items often
 * omit unit fields — units come from the weather entity's state attributes.
 */
export function mapHaWeather(
  forecastItems: Record<string, unknown>[],
  attrs: Record<string, unknown>,
  state?: string,
): WeatherData {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const attrTempUnit = asString(attrs["temperature_unit"]);
  const attrWindUnit = asString(attrs["wind_speed_unit"]);
  const attrPrecipUnit = asString(attrs["precipitation_unit"]);
  const visibilityUnit = asString(attrs["visibility_unit"]);

  const weekly: WeeklyDay[] = forecastItems.slice(0, 9).map((item, i) => {
    const datetime = asString(item.datetime) ?? "";
    const dayPart = datetime.slice(0, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(dayPart)
      ? new Date(`${dayPart}T12:00:00`)
      : datetime
        ? new Date(datetime)
        : new Date();
    const tempUnit = asString(item.temperature_unit) ?? attrTempUnit;
    const windUnit = asString(item.wind_speed_unit) ?? attrWindUnit;
    const precipUnit = asString(item.precipitation_unit) ?? attrPrecipUnit;
    const tempMaxRaw = asNumber(item.temperature);
    const tempMinRaw = asNumber(item.templow);
    const precipRaw = asNumber(item.precipitation);
    const windRaw = asNumber(item.wind_speed);
    const windBearing = asNumber(item.wind_bearing);
    return {
      dayLabel: i === 0 ? "Today" : dayNames[date.getDay()],
      date: ymd(date),
      tempMin: Math.round(toFahrenheit(tempMinRaw ?? tempMaxRaw ?? 0, tempUnit)),
      tempMax: Math.round(toFahrenheit(tempMaxRaw ?? tempMinRaw ?? 0, tempUnit)),
      precipitation: Math.round(asNumber(item.precipitation_probability) ?? 0),
      ...(precipRaw !== undefined
        ? { precipitationIn: Math.round(toInches(precipRaw, precipUnit) * 100) / 100 }
        : {}),
      ...(windRaw !== undefined ? { windMph: Math.round(toMph(windRaw, windUnit)) } : {}),
      ...(windBearing !== undefined ? { windDirectionDeg: Math.round(windBearing) } : {}),
      condition: mapHaCondition(asString(item.condition)),
    };
  });

  const temperatureRaw = asNumber(attrs["temperature"]);
  const humidity = asNumber(attrs["humidity"]);
  const windSpeed = asNumber(attrs["wind_speed"]);
  const windBearing = asNumber(attrs["wind_bearing"]);
  const apparent = asNumber(attrs["apparent_temperature"]);
  const visibility = asNumber(attrs["visibility"]);

  // Never treat an unavailable/unknown entity state as a real condition.
  const usableState =
    state && state !== "unavailable" && state !== "unknown" ? state : undefined;
  const current: CurrentWeather | null = usableState
    ? {
        temperature: Math.round(
          toFahrenheit(temperatureRaw ?? weekly[0]?.tempMax ?? 0, attrTempUnit),
        ),
        condition: mapHaCondition(usableState),
        ...(humidity !== undefined ? { humidity: Math.round(humidity) } : {}),
        ...(windSpeed !== undefined
          ? { windMph: Math.round(toMph(windSpeed, attrWindUnit)) }
          : {}),
        ...(windBearing !== undefined ? { windDirectionDeg: Math.round(windBearing) } : {}),
        ...(apparent !== undefined
          ? { apparentTemperature: Math.round(toFahrenheit(apparent, attrTempUnit)) }
          : {}),
        ...(visibility !== undefined
          ? { visibilityMiles: Math.round(toMiles(visibility, visibilityUnit) * 10) / 10 }
          : {}),
      }
    : null;

  return { current, weekly };
}

/** Fetch weather from Open-Meteo using the configured ZIP code or device geolocation. */
async function fetchOpenMeteoWeather(
  weatherZipCode: string,
): Promise<{ data: WeatherData; label: string | null }> {
  const normalizedZip = normalizeUsZip(weatherZipCode);
  const zipCoords = normalizedZip ? await getCoordsFromZip(normalizedZip) : null;
  const coords = zipCoords ?? (await getCurrentPosition());
  // Without a ZIP or granted geolocation there is no real location — never show a
  // made-up fallback city (previously New York).
  if (!coords) {
    throw new WeatherLocationError();
  }
  const { lat, lon } = coords;
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,apparent_temperature,visibility",
  );
  url.searchParams.set("wind_speed_unit", "mph");
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant,sunrise,sunset",
  );
  url.searchParams.set("temperature_unit", "fahrenheit");
  url.searchParams.set("precipitation_unit", "inch");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "9");
  if (!ALLOWED_HOSTS.has(url.host)) throw new Error("Blocked weather host");
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
  const json: unknown = await response.json();
  if (!isRecord(json)) throw new Error("Weather response was not an object");
  // SAFETY: forecastFromOpenMeteo validates each field defensively and returns null for bad shapes.
  const parsed = forecastFromOpenMeteo(json as Parameters<typeof forecastFromOpenMeteo>[0]);
  if (!parsed) throw new Error("Weather response had no forecast data");
  return { data: parsed, label: zipCoords?.locationLabel ?? null };
}

function buildDemoWeatherData(): WeatherData {
  const weekly = buildMockWeeklyForecast();
  return {
    current: {
      temperature: weekly[0].tempMax,
      condition: weekly[0].condition,
      humidity: 55,
      windMph: weekly[0].windMph ?? 6,
      windDirectionDeg: weekly[0].windDirectionDeg ?? 200,
      apparentTemperature: weekly[0].tempMax - 3,
      visibilityMiles: 6.2,
    },
    weekly,
  };
}

function useWeatherDataState(): WeatherDataWithMeta {
  const { settings } = useAppContext();
  const skydark = useSkydarkDataContext();
  const location = useLocation();
  const conn = skydark?.data?.connection ?? null;
  const weatherEntityId = skydark?.data?.config?.weather_entity?.trim() ?? "";
  const weatherZipCode = settings.weatherZipCode;

  const [weatherData, setWeatherData] = useState<WeatherData | null>(() =>
    isSkydarkDemo ? buildDemoWeatherData() : null,
  );
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [source, setSource] = useState<WeatherSource>(isSkydarkDemo ? "demo" : "none");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [initialFetchComplete, setInitialFetchComplete] = useState(isSkydarkDemo);
  const [refreshTick, setRefreshTick] = useState(0);

  const refresh = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  const retryCountRef = useRef(0);

  useEffect(() => {
    if (isSkydarkDemo) return;
    let cancelled = false;
    let timer: number | undefined;
    let inFlight = false;

    const schedule = (delayMs: number) => {
      if (cancelled) return;
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(tick, delayMs);
    };

    const tick = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) {
        // Page hidden: skip polling and re-check shortly.
        schedule(WEATHER_HIDDEN_CHECK_MS);
        return;
      }
      void fetchWeather();
    };

    const fetchWeather = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      setRefreshing(true);
      let result: { data: WeatherData; label: string | null; source: WeatherSource } | null = null;
      let lastError: string | null = null;
      let locationUnavailable = false;

      try {
        if (conn && weatherEntityId) {
          try {
            const ha = await fetchHaWeather(conn, weatherEntityId);
            if (ha) result = { ...ha, source: "ha" };
            else lastError = "Home Assistant weather entity returned no forecast";
          } catch (err) {
            lastError = err instanceof Error ? err.message : "Home Assistant weather request failed";
          }
        }

        if (!result) {
          try {
            const om = await fetchOpenMeteoWeather(weatherZipCode);
            result = { ...om, source: "open-meteo" };
          } catch (err) {
            lastError = err instanceof Error ? err.message : "Weather request failed";
            if (err instanceof WeatherLocationError) {
              locationUnavailable = true;
            }
          }
        }

        if (cancelled) return;

        if (result) {
          setWeatherData(result.data);
          setLocationLabel(result.label);
          setSource(result.source);
          setError(null);
          retryCountRef.current = 0;
          // Regular 30-min refresh with a little jitter to avoid herd effects.
          schedule(WEATHER_REFRESH_MS + Math.floor(Math.random() * 60_000));
        } else {
          // Transient failure: keep last-good data (do not blank the card) and
          // retry with exponential backoff, mirroring useSkydarkData. A missing
          // location is permanent, so surface it and stop scheduling retries.
          setError(lastError ?? "Weather unavailable");
          if (locationUnavailable) {
            retryCountRef.current = 0;
          } else {
            const delay = Math.min(
              WEATHER_RETRY_BASE_MS * Math.pow(WEATHER_RETRY_BACKOFF, retryCountRef.current),
              WEATHER_RETRY_MAX_MS,
            );
            retryCountRef.current += 1;
            schedule(delay);
          }
        }
      } finally {
        if (!cancelled) {
          setRefreshing(false);
          setInitialFetchComplete(true);
        }
        inFlight = false;
      }
    };

    const handleVisibility = () => {
      if (cancelled || document.hidden) return;
      if (timer !== undefined) window.clearTimeout(timer);
      void fetchWeather();
    };

    document.addEventListener("visibilitychange", handleVisibility);

    retryCountRef.current = 0;
    void fetchWeather();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [conn, weatherEntityId, weatherZipCode, refreshTick]);

  return useMemo(() => {
    const demoCondition = resolveDemoWeatherOverride(location.search);
    const patch = (data: WeatherData): WeatherData =>
      demoCondition ? applyDemoWeatherCondition(data, demoCondition) : data;

    if (weatherData) {
      return {
        ...patch(weatherData),
        locationLabel,
        refreshing,
        refresh,
        initialFetchComplete,
        available: true,
        source,
        error,
      };
    }
    return {
      current: null,
      weekly: [],
      locationLabel: null,
      refreshing,
      refresh,
      initialFetchComplete,
      available: false,
      source: "none",
      error,
    };
  }, [
    weatherData,
    locationLabel,
    refreshing,
    refresh,
    location.search,
    initialFetchComplete,
    source,
    error,
  ]);
}

const WeatherContext = createContext<WeatherDataWithMeta | null>(null);

export function WeatherProvider({ children }: { children: ReactNode }) {
  const value = useWeatherDataState();
  return <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>;
}

const EMPTY_WEATHER: WeatherDataWithMeta = {
  current: null,
  weekly: [],
  locationLabel: null,
  refreshing: false,
  refresh: () => {},
  initialFetchComplete: true,
  available: false,
  source: "none",
  error: null,
};

export function useWeatherData(): WeatherDataWithMeta {
  return useContext(WeatherContext) ?? EMPTY_WEATHER;
}
