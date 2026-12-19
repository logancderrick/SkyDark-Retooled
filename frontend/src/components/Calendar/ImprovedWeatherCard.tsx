import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CurrentWeather, WeeklyDay } from "../../hooks/useWeeklyWeather";
import { getWeatherIcon } from "../../hooks/useWeeklyWeather";
import { weatherCardBackgroundUrl, weatherHeroBackgroundUrl } from "../../lib/branding";

type Condition = WeeklyDay["condition"];

/* -------------------------------------------------------------------------- */
/* Inline SVG glyphs                                                          */
/* -------------------------------------------------------------------------- */

function ConditionGlyph({ condition, size = 36 }: { condition: Condition; size?: number }) {
  const stroke = "rgba(255,255,255,0.92)";
  switch (condition) {
    case "sunny":
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
          <circle cx="24" cy="24" r="9" fill="#FFC857" />
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i * Math.PI) / 4;
            const x1 = 24 + Math.cos(a) * 14;
            const y1 = 24 + Math.sin(a) * 14;
            const x2 = 24 + Math.cos(a) * 19;
            const y2 = 24 + Math.sin(a) * 19;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#FFC857"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      );
    case "partly-cloudy":
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
          <circle cx="18" cy="18" r="7" fill="#FFC857" />
          <path
            d="M14 30c0-5 4-8 8.5-8 3 0 5.5 1.6 6.7 4.1.5-.1 1-.1 1.4-.1 3.5 0 6.4 2.9 6.4 6.4S33.7 38 30.5 38H17.5C13.9 38 11 35.4 11 32c0-1.7.7-3.2 1.8-4.3"
            fill="#E2E8F0"
            stroke={stroke}
            strokeWidth="1.2"
          />
        </svg>
      );
    case "cloudy":
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
          <path
            d="M14 32c0-5 4-8 8.5-8 3 0 5.5 1.6 6.7 4.1.5-.1 1-.1 1.4-.1 3.5 0 6.4 2.9 6.4 6.4S33.7 40 30.5 40H17.5C13.9 40 11 37.4 11 34c0-1.7.7-3.2 1.8-4.3"
            fill="#CBD5E1"
            stroke={stroke}
            strokeWidth="1.2"
          />
          <path
            d="M11 22c0-4 3-6.5 6.5-6.5 2.5 0 4.5 1.4 5.5 3.4.4-.1.8-.1 1.1-.1 2.8 0 5 2.4 5 5.2"
            fill="#E2E8F0"
            stroke={stroke}
            strokeWidth="1.2"
          />
        </svg>
      );
    case "rain":
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
          <path
            d="M14 26c0-5 4-8 8.5-8 3 0 5.5 1.6 6.7 4.1.5-.1 1-.1 1.4-.1 3.5 0 6.4 2.9 6.4 6.4S33.7 34 30.5 34H17.5C13.9 34 11 31.4 11 28c0-1.7.7-3.2 1.8-4.3"
            fill="#94A3B8"
            stroke={stroke}
            strokeWidth="1.2"
          />
          {[
            [18, 38],
            [24, 41],
            [30, 38],
          ].map(([x, y], i) => (
            <line
              key={i}
              x1={x}
              y1={y - 4}
              x2={x - 2}
              y2={y}
              stroke="#60A5FA"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
        </svg>
      );
    case "snow":
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
          <path
            d="M14 26c0-5 4-8 8.5-8 3 0 5.5 1.6 6.7 4.1.5-.1 1-.1 1.4-.1 3.5 0 6.4 2.9 6.4 6.4S33.7 34 30.5 34H17.5C13.9 34 11 31.4 11 28c0-1.7.7-3.2 1.8-4.3"
            fill="#CBD5E1"
            stroke={stroke}
            strokeWidth="1.2"
          />
          {[
            [17, 40],
            [24, 42],
            [31, 40],
          ].map(([x, y], i) => (
            <text
              key={i}
              x={x}
              y={y}
              textAnchor="middle"
              fill="#E0F2FE"
              fontSize="9"
              fontFamily="sans-serif"
            >
              ✶
            </text>
          ))}
        </svg>
      );
  }
}


function DropletIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" className="shrink-0 fill-current opacity-80" aria-hidden>
      <path d="M12 2C8.5 7 5 11.5 5 15a7 7 0 0 0 14 0c0-3.5-3.5-8-7-13z" />
    </svg>
  );
}

function WindIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0 opacity-80" aria-hidden>
      <path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function conditionLabel(c: Condition | undefined): string {
  switch (c) {
    case "sunny":
      return "Sunny";
    case "partly-cloudy":
      return "Partly cloudy";
    case "cloudy":
      return "Cloudy";
    case "rain":
      return "Rain";
    case "snow":
      return "Snow";
    default:
      return "—";
  }
}

/** Unambiguous label: Today / Tmrw, then weekday + date. Uses the forecast date when present. */
function shortDay(day: WeeklyDay, index: number): string {
  const d = new Date();
  const iso = day.date;
  const parsed = iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) {
    d.setTime(parsed.getTime());
  } else {
    d.setDate(d.getDate() + index);
  }
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
    new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Tmrw";
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
  return `${wd} ${d.getDate()}`;
}

function formatTime(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/* -------------------------------------------------------------------------- */
/* Drag-to-scroll wrapper for horizontal forecast lists                       */
/* -------------------------------------------------------------------------- */

function DragScroll({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ active: false, startX: 0, startScroll: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onPointerDown = (e: PointerEvent) => {
      // Only react to mouse / pen; let touch use native momentum scrolling.
      if (e.pointerType === "touch") return;
      drag.current.active = true;
      drag.current.startX = e.clientX;
      drag.current.startScroll = el.scrollLeft;
      el.setPointerCapture(e.pointerId);
      el.classList.add("cursor-grabbing");
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!drag.current.active) return;
      const dx = e.clientX - drag.current.startX;
      el.scrollLeft = drag.current.startScroll - dx;
    };
    const stop = (e: PointerEvent) => {
      drag.current.active = false;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // pointer capture may not be active; ignore
      }
      el.classList.remove("cursor-grabbing");
    };
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", stop);
      el.removeEventListener("pointercancel", stop);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`overflow-x-auto cursor-grab select-none scrollbar-thin ${className}`}
      style={{ scrollbarWidth: "thin" }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Full-size photo lightbox (portal, Escape + backdrop close)                 */
/* -------------------------------------------------------------------------- */

function PhotoLightbox({ src, open, onClose }: { src: string; open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Family photo"
      onClick={onClose}
    >
      <img
        src={src}
        alt="Family photo, full size"
        className="max-h-[80vh] max-w-full rounded-lg object-contain"
        onClick={(e) => e.stopPropagation()}
      />
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------------------- */
/* Horizontal scrollable forecast                                             */
/* -------------------------------------------------------------------------- */

function SimpleForecastRow({ days }: { days: WeeklyDay[] }) {
  return (
    <DragScroll className="-mx-1">
      <ul className="flex w-max min-w-full snap-x items-stretch gap-1.5 px-1 pb-1 pr-4">
        {days.map((d, i) => (
          <li
            key={`sf-${i}`}
            className="flex min-w-[64px] flex-1 snap-start flex-col items-center gap-0.5 rounded-lg border border-white/10 bg-slate-950/45 px-1 py-1.5 text-white backdrop-blur-sm"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide text-white/85">
              {shortDay(d, i)}
            </span>
            <ConditionGlyph condition={d.condition} size={28} />
            <div className="flex items-baseline gap-1 text-xs tabular-nums leading-tight">
              <span className="font-semibold text-white">{d.tempMax}°</span>
              <span className="text-white/55">{d.tempMin}°</span>
            </div>
            {d.precipitationIn ? (
              <div
                className="rounded-md bg-sky-400/25 px-1 py-0.5 text-[10px] font-medium text-sky-100"
                title={`${d.precipitationIn} in precipitation`}
              >
                {d.precipitationIn.toFixed(2).replace(/\.?0+$/, "")} in
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </DragScroll>
  );
}

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

export interface ImprovedWeatherCardProps {
  current: CurrentWeather | null;
  weekly: WeeklyDay[];
  locationLabel?: string | null;
  /** Falls back to "Home" like the reference card. */
  locationFallback?: string;
  className?: string;
  /** Optional custom background image URL. Falls back to default if not provided. */
  backgroundImageUrl?: string;
  /** Slim expandable strip (calendar dashboard) instead of the full card. */
  compact?: boolean;
}

export default function ImprovedWeatherCard({
  current,
  weekly,
  locationLabel,
  locationFallback = "Home",
  className = "",
  backgroundImageUrl,
  compact = false,
}: ImprovedWeatherCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const days = useMemo(() => weekly.slice(0, 9), [weekly]);
  const photoSrc = backgroundImageUrl || weatherCardBackgroundUrl;
  const today = days[0];
  const cur = current;


  const condition = cur?.condition ?? today?.condition ?? "cloudy";
  const unavailable = !cur && days.length === 0;
  const showFull = !compact || expanded;
  // Compact hero uses the panoramic strip (same 9.87:1 shape, nothing cropped) unless a
  // custom background is configured; full/expanded card and lightbox keep the full photo.
  const bgSrc = !showFull && !backgroundImageUrl ? weatherHeroBackgroundUrl : photoSrc;


  return (
    <section
      aria-label="Weather forecast"
      className={`relative isolate overflow-hidden rounded-2xl border border-white/10 text-white shadow-skydark ${className}`}
      style={{ backgroundColor: "#0B1A33" }}
    >
      {/* Full-bleed photo background for both modes (compact hero: panoramic strip with
          the whole family on the right; expanded card: full photo, family-band crop).
          Img layer avoids blank CSS background repaints after lazy calendar remount. */}
      <img
        src={bgSrc}
        alt=""
        aria-hidden
        decoding="async"
        className={`pointer-events-none absolute inset-0 z-0 h-full w-full object-cover ${
          bgSrc === weatherHeroBackgroundUrl ? "object-right" : "object-[center_38%]"
        }`}
      />
      {showFull ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-r from-slate-950/60 via-slate-950/25 to-slate-950/50"
        />
      ) : (
        /* Compact hero: light gradient only over the left ~55% so the family behind
           the weather text stays visible; tiles carry their own chip backgrounds. */
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 z-0 w-[55%] bg-gradient-to-r from-slate-950/70 via-slate-950/35 to-transparent"
        />
      )}
      {showFull ? (
      <div className="relative z-10 flex flex-col gap-2 p-3">
        {compact && (
          <button
            type="button"
            data-compact
            onClick={() => setExpanded(false)}
            aria-label="Collapse weather forecast"
            className="flex items-center justify-center gap-1 self-end rounded-lg px-2 py-1 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <polyline points="18 15 12 9 6 15" />
            </svg>
            Show less
          </button>
        )}
        {/* Compact header: current conditions on one row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <ConditionGlyph condition={condition} size={38} />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-base font-semibold tracking-tight drop-shadow">
                {unavailable ? "Weather unavailable" : conditionLabel(condition)}
              </p>
              <p className="truncate text-[11px] text-white/75">
                {locationLabel || locationFallback}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 text-right leading-tight">
            <div>
              <p className="text-4xl font-bold tabular-nums drop-shadow">
                {cur ? `${cur.temperature}°` : "—"}
              </p>
              {today && (
                <p className="text-xs tabular-nums text-white/80">
                  {today.tempMax}° / {today.tempMin}°
                </p>
              )}
            </div>
            <div className="hidden flex-col items-end gap-0.5 text-[11px] tabular-nums text-white/75 sm:flex">
              {cur?.humidity != null && (
                <span className="inline-flex items-center gap-1">
                  <DropletIcon /> {cur.humidity}%
                </span>
              )}
              {(today?.sunriseIso || today?.sunsetIso) && (
                <span className="inline-flex items-center gap-1.5">
                  {today?.sunriseIso ? <span>↑ {formatTime(today.sunriseIso)}</span> : null}
                  {today?.sunsetIso ? <span>↓ {formatTime(today.sunsetIso)}</span> : null}
                </span>
              )}
              {cur?.windMph != null && (
                <span className="inline-flex items-center gap-1">
                  <WindIcon /> {cur.windMph} mph
                </span>
              )}
            </div>
          </div>
        </div>

        <SimpleForecastRow days={days} />
      </div>
      ) : (
      <div className="relative z-10 flex h-[130px] items-stretch xl:h-[180px]">
        {/* Left: current conditions + 7-day tiles over the photo; right side stays photo. */}
        <div className="flex w-full max-w-[900px] min-w-0 flex-col justify-between gap-2 p-3">
          <button
            type="button"
            data-compact
            onClick={() => setExpanded(true)}
            aria-expanded="false"
            aria-label="Expand weather forecast"
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <ConditionGlyph condition={condition} size={34} />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-base font-semibold tracking-tight drop-shadow">
                  {unavailable ? "Weather unavailable" : conditionLabel(condition)}
                </p>
                <p className="truncate text-[12px] text-white/75">
                  {locationLabel || locationFallback}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3 text-right leading-tight">
              <div>
                <p className="text-4xl font-bold tabular-nums drop-shadow">
                  {cur ? `${cur.temperature}°` : "—"}
                </p>
                {today && (
                  <p className="text-[12px] tabular-nums text-white/80">
                    {today.tempMax}° / {today.tempMin}°
                  </p>
                )}
              </div>
              <div className="hidden flex-col items-end gap-0.5 text-[12px] tabular-nums text-white/75 sm:flex">
                {cur?.humidity != null && (
                  <span className="inline-flex items-center gap-1">
                    <DropletIcon /> {cur.humidity}%
                  </span>
                )}
                {(today?.sunriseIso || today?.sunsetIso) && (
                  <span className="inline-flex items-center gap-1.5">
                    {today?.sunriseIso ? <span>↑ {formatTime(today.sunriseIso)}</span> : null}
                    {today?.sunsetIso ? <span>↓ {formatTime(today.sunsetIso)}</span> : null}
                  </span>
                )}
                {cur?.windMph != null && (
                  <span className="inline-flex items-center gap-1">
                    <WindIcon /> {cur.windMph} mph
                  </span>
                )}
              </div>
            </div>
          </button>
          <ul className="flex w-full items-stretch gap-1.5 overflow-x-auto pb-1" aria-hidden>
            {days.slice(0, 7).map((d, i) => (
              <li
                key={`strip-${i}`}
                className="flex min-w-[72px] flex-1 flex-col items-center gap-0.5 rounded-md bg-slate-950/40 px-1 py-1"
              >
                <span className="w-full truncate text-center text-[12px] font-semibold uppercase tracking-wide text-white/80">
                  {shortDay(d, i)}
                </span>
                <span className="text-base leading-none">{getWeatherIcon(d.condition)}</span>
                <span className="whitespace-nowrap text-[12px] tabular-nums leading-tight text-white/90">
                  {d.tempMax}°<span className="text-white/55"> / {d.tempMin}°</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        {/* Small unobtrusive control opening the uncropped full photo (lightbox); top-right
            so it sits over the trees, not the tortoise on the ledge. `!absolute` because the
            unlayered `button[data-compact] { position: relative }` in index.css beats `absolute`. */}
        <button
          type="button"
          data-compact
          onClick={() => setLightboxOpen(true)}
          aria-label="View full family photo"
          title="View full family photo"
          className="!absolute right-2 top-2 z-20 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/40 text-white/75 backdrop-blur-sm transition-colors hover:bg-slate-950/60 hover:text-white"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 3h6v6" />
            <path d="M9 21H3v-6" />
            <path d="M21 3l-7 7" />
            <path d="M3 21l7-7" />
          </svg>
        </button>
      </div>
      )}
      <PhotoLightbox src={photoSrc} open={lightboxOpen} onClose={() => setLightboxOpen(false)} />
    </section>
  );
}
