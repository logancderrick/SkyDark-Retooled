import type { ReactNode } from "react";
import { useSkydarkDataContext } from "../contexts/SkydarkDataContext";

function BootstrapSplash() {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-skydark-bg px-6 text-center text-skydark-text">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-skydark-border border-t-skydark-accent" aria-hidden />
      <p className="text-sm text-skydark-text-secondary">Loading SkyDark…</p>
    </div>
  );
}

/**
 * Delays showing the main shell until SkyDark's first HA payload has finished loading.
 * Weather loads in the background (inside WeatherProvider) so a slow or offline
 * weather request never blocks the calendar from opening.
 */
export default function AppBootstrapGate({ children }: { children: ReactNode }) {
  const skydark = useSkydarkDataContext();

  const skydarkSettled = skydark?.data == null ? true : !skydark.data.loading;
  const ready = skydarkSettled;

  if (!ready) {
    return <BootstrapSplash />;
  }

  return <>{children}</>;
}
