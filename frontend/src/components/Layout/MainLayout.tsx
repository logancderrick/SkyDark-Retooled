import { ReactNode, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import MobileNav from "./MobileNav";
import Header from "./Header";
import { useAppContext } from "../../contexts/AppContext";
import { useSkydarkDataContext } from "../../contexts/SkydarkDataContext";
import { isSkydarkDemo } from "../../lib/demoMode";
import { useIdleDetection } from "../../hooks/useIdleDetection";

interface MainLayoutProps {
  children: ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const { pathname } = useLocation();
  const { settings, isLocked, setIsLocked } = useAppContext();
  const skydark = useSkydarkDataContext();
  const [isPortrait, setIsPortrait] = useState(false);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const [dismissedWarning, setDismissedWarning] = useState<string | null>(null);
  const [demoChipDismissed, setDemoChipDismissed] = useState(false);
  const dataError = skydark?.data?.error ?? null;
  const dataWarning = skydark?.data?.warning ?? null;

  useEffect(() => {
    if (!dataError) setDismissedError(null);
  }, [dataError]);

  useEffect(() => {
    if (!dataWarning) setDismissedWarning(null);
  }, [dataWarning]);

  const { isIdle } = useIdleDetection(
    settings.autoRelockMinutes,
    !!(settings.lockEnabled && !isLocked && settings.autoRelockEnabled)
  );

  useEffect(() => {
    if (isIdle) setIsLocked(true);
  }, [isIdle, setIsLocked]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mediaQuery = window.matchMedia("(orientation: portrait)");
    const updateOrientation = () => setIsPortrait(mediaQuery.matches);
    updateOrientation();
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", updateOrientation);
      return () => mediaQuery.removeEventListener("change", updateOrientation);
    }
    mediaQuery.addListener(updateOrientation);
    return () => mediaQuery.removeListener(updateOrientation);
  }, []);

  const isCalendar = pathname.includes("calendar");
  /**
   * Calendar manages its own internal scroll (top weather card stays put,
   * the 4-week grid scrolls inside its container). Lock the viewport in
   * every orientation so the wall dashboard never spills the whole page.
   */
  const shouldLockToViewport = isCalendar;
  /** When viewport is locked we want the chrome column to be height-constrained too. */
  const lockShell = shouldLockToViewport || !isPortrait;
  /**
   * Desktop landscape uses a fixed-height shell (`h-screen overflow-hidden`). Putting
   * `overflow-y-auto` only on `<main>` breaks flex shrink (`min-h-0`), so non-calendar views
   * can end up with ~0 usable height while Calendar/Cameras still fill via inner scroll regions.
   * Route scrolling inside an explicit flex child restores layout for Tasks, Lists, etc.
   */
  const scrollMainInFlexChild = lockShell && !shouldLockToViewport;

  return (
    <div
      className={`flex bg-skydark-bg font-sans text-skydark-text max-w-full ${
        lockShell ? "h-screen max-h-screen overflow-hidden" : "min-h-screen flex-col"
      }`}
    >
      {!isPortrait && <Sidebar />}
      <div
        className={`flex flex-1 flex-col min-w-0 ${
          lockShell ? "min-h-0 overflow-hidden" : "min-h-screen"
        }`}
      >
        {!isPortrait && <MobileNav />}
        <div className="shrink-0">
          <Header />
        </div>
        {dataError && dataError !== dismissedError && (
          <div
            role="alert"
            className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 flex items-center justify-center gap-3"
          >
            <span className="min-w-0 truncate">SkyDark data is unavailable: {dataError}</span>
            <button
              type="button"
              onClick={() => void skydark?.refetch()}
              className="shrink-0 font-medium underline hover:text-red-900"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setDismissedError(dataError)}
              className="shrink-0 text-red-700 underline hover:text-red-900"
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        )}
        {dataWarning && dataWarning !== dismissedWarning && (
          <div
            role="status"
            className="shrink-0 border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-800 flex items-center justify-center gap-3"
          >
            <span className="min-w-0 truncate">SkyDark data is partially loaded: {dataWarning}</span>
            <button
              type="button"
              onClick={() => void skydark?.refetch()}
              className="shrink-0 font-medium underline hover:text-sky-900"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setDismissedWarning(dataWarning)}
              className="shrink-0 text-sky-700 underline hover:text-sky-900"
              aria-label="Dismiss notice"
            >
              Dismiss
            </button>
          </div>
        )}
        <main
          className={`flex-1 bg-skydark-bg p-5 sm:p-6 ${
            lockShell ? "min-h-0 flex flex-col overflow-hidden" : ""
          } ${shouldLockToViewport ? "overflow-hidden" : scrollMainInFlexChild ? "" : "overflow-y-auto"} ${
            isPortrait && !shouldLockToViewport ? "pb-24" : ""
          }`}
        >
          {scrollMainInFlexChild ? (
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          ) : (
            children
          )}
        </main>
        {isSkydarkDemo && !demoChipDismissed && (
          <div
            role="status"
            className={`fixed z-40 flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 py-0.5 pl-3 pr-0.5 text-xs text-amber-950 shadow-md dark:border-amber-700/60 dark:bg-amber-950 dark:text-amber-100 ${
              "phone:bottom-20 phone:left-3 sm:left-1/2 sm:top-3 sm:-translate-x-1/2"
            }`}
            title="Demo mode — no Home Assistant connection. Sample data for layout review; changes are not saved to HA."
          >
            <span>Demo mode — sample data</span>
            <button
              type="button"
              onClick={() => setDemoChipDismissed(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base hover:bg-amber-100 dark:hover:bg-amber-900"
              aria-label="Dismiss demo notice"
            >
              ×
            </button>
          </div>
        )}
        {isPortrait && <MobileNav position="bottom" forceVisible iconOnly />}
      </div>
    </div>
  );
}
