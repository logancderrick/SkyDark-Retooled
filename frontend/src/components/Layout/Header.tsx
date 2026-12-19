import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAppContext } from "../../contexts/AppContext";
import PinPrompt from "../Common/PinPrompt";
import { useWeatherData, getWeatherIcon } from "../../hooks/useWeeklyWeather";
import { publicLogoUrl } from "../../lib/branding";
import ThemeToggleButton from "../Common/ThemeToggleButton";
import {
  isHaChromeHidden,
  isInHaIframe,
  onHaChromeStateChange,
  toggleHaChrome,
} from "../../lib/hideHaChrome";

interface HeaderProps {
  weatherEntity?: string;
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}

function UnlockIcon({ className }: { className?: string }) {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 019.9-1" />
    </svg>
  );
}

export default function Header({
  weatherEntity: _weatherEntity,
}: HeaderProps) {
  const { pathname } = useLocation();
  const [time, setTime] = useState("");
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);
  const { settings, isLocked, unlockApp, setIsLocked } = useAppContext();

  // Track whether the HA sidebar + header are currently hidden
  const [haChromeHidden, setHaChromeHidden] = useState(isHaChromeHidden);
  useEffect(() => onHaChromeStateChange(setHaChromeHidden), []);
  /** Only offer the HA sidebar/header toggle inside HA's own iframe panel. */
  const inHaIframe = isInHaIframe();
  /** Calendar body already has a full-width forecast card; skip duplicate header strip there. */
  const hideHeaderForecastOnCalendar = pathname === "/calendar";
  const weather = useWeatherData();
  const currentWeather = weather.current;
  const familyName = settings.familyName?.trim() || "Family";

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
        })
      );
    };
    update();

    // Display only shows HH:MM, so sync to the minute boundary instead of re-rendering
    // the whole header tree every second.
    let intervalId: number | undefined;
    let timeoutId: number | undefined;
    const now = new Date();
    const msToNextMinute = 60_000 - now.getSeconds() * 1000 - now.getMilliseconds();
    timeoutId = window.setTimeout(() => {
      update();
      intervalId = window.setInterval(update, 60_000);
    }, msToNextMinute);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  return (
    <header
      className="px-4 sm:px-6 py-3 sm:py-2 border-b border-skydark-border bg-skydark-bg"
      style={{ minHeight: 64 }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-wrap phone:flex-1 phone:flex-nowrap">
          <img
            src={publicLogoUrl}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 object-contain shrink-0 md:hidden phone:hidden"
            aria-hidden
          />
          <h1 className="text-lg sm:text-xl font-semibold text-skydark-text truncate min-w-0 phone:flex-1">
            {familyName}
          </h1>
          <span className="text-base sm:text-lg font-semibold text-skydark-text shrink-0 tabular-nums">
            {time}
          </span>
          {weather.locationLabel && (
            <span className="text-sm sm:text-base font-medium text-skydark-text-secondary shrink-0 phone:hidden">
              {weather.locationLabel}
            </span>
          )}
          <span className="text-base sm:text-lg font-semibold text-skydark-text shrink-0">
            {currentWeather
              ? `${getWeatherIcon(currentWeather.condition)} ${currentWeather.temperature}°`
              : "Weather"}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 min-w-0">
          {/* HA sidebar/header toggle */}
          {inHaIframe && (
          <button
            type="button"
            onClick={toggleHaChrome}
            title={haChromeHidden ? "Show Home Assistant sidebar and header" : "Hide Home Assistant sidebar and header (full-screen view)"}
            aria-label={haChromeHidden ? "Show Home Assistant sidebar and header" : "Hide Home Assistant sidebar and header"}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity focus:outline-none focus:ring-2 focus:ring-skydark-accent phone:hidden"
          >
            {/* Panel / sidebar icon */}
            <svg
              width={20}
              height={20}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-skydark-text"
              aria-hidden
            >
              {haChromeHidden ? (
                /* Sidebar-hidden state: show "expand" arrows */
                <>
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="9" y1="3" x2="9" y2="21" />
                  <polyline points="13 8 17 12 13 16" />
                </>
              ) : (
                /* Sidebar-visible state: show "collapse" arrows */
                <>
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="9" y1="3" x2="9" y2="21" />
                  <polyline points="15 8 11 12 15 16" />
                </>
              )}
            </svg>
          </button>
          )}
          <ThemeToggleButton />
          {settings.showTopWeeklyForecast &&
            !hideHeaderForecastOnCalendar &&
            weather.weekly.length > 0 && (
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1 max-w-[52vw] phone:hidden"
              aria-label="Top weekly forecast"
            >
              {weather.weekly.slice(0, 7).map((day) => (
                <div
                  key={day.dayLabel}
                  className="rounded-lg border border-skydark-border bg-skydark-surface px-2 py-1 min-w-[86px] text-center"
                >
                  <div className="text-[11px] font-medium text-skydark-text-secondary">{day.dayLabel}</div>
                  <div className="text-sm">{getWeatherIcon(day.condition)}</div>
                  <div className="text-[11px] text-skydark-text">
                    {day.tempMin}° / {day.tempMax}°
                  </div>
                </div>
              ))}
            </div>
          )}
          {settings.lockEnabled && (
            <div className="flex items-center shrink-0">
              {isLocked ? (
                <button
                  type="button"
                  onClick={() => setShowUnlockPrompt(true)}
                  className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-skydark-surface-muted focus:outline-none focus:ring-2 focus:ring-skydark-accent"
                  aria-label="Unlock (enter PIN)"
                >
                  <LockIcon className="w-6 h-6 text-red-500" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsLocked(true)}
                  className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-skydark-surface-muted focus:outline-none focus:ring-2 focus:ring-skydark-accent"
                  aria-label="Lock"
                >
                  <UnlockIcon className="w-6 h-6 text-green-500" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <PinPrompt
        open={showUnlockPrompt}
        onClose={() => setShowUnlockPrompt(false)}
        onVerify={(pin) => unlockApp(pin)}
        title="Enter PIN to unlock"
      />
    </header>
  );
}
