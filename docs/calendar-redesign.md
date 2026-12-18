# Calendar view redesign

Focus: the default 4-week calendar is the main wall-display view, so it should show all four weeks at
once, scroll smoothly on busy days, and be easy to tap from a touch screen or wall tablet.

## Before / after

### Before

![Calendar before redesign](mockups/calendar-before.webp)

- The 346 px weather card pushed the 4th week below the fold (`min-h-[100px]` cells + page scroll).
- Event chips were 20 px bars with saturated backgrounds and single-line tiny text.
- Expanding a busy day used an inline "Show less" toggle that pushed the grid and still only
  scrolled a 12 rem box (`max-h-48`); "+2 events" was a small target.
- Tapping anywhere on a day opened "add event", including while trying to hit an event.

### After

![Calendar after redesign](mockups/calendar-after.webp)

- Weather card is compact (~190 px): one row for current conditions, full-width 9-day strip, SVG
  icons, readable scrim over the photo background.
- The 4-week grid fills the remaining viewport height (`grid-rows-4`, `min-h-0`) so every week is visible.
- Each day cell has:
  - a 36 px round date button (tap = add event, with aria-label "Add event on …"),
  - an event-count badge that opens the day panel,
  - a scrollable event list (`overscroll-contain`, `touch-action: pan-y`, slim themed scrollbar),
  - 36 px tall tinted event chips with a 4 px color bar, start time prefix and truncated title,
  - a "View all N" button when more than two events are present,
  - a faint "+ Add" affordance in empty cells (hover-reveal on pointer devices).
- Today gets an accent ring + filled date pill; weekends are subtly tinted; outside-month days are dimmed.
- **Day detail panel** (slide-over modal): full-height comfortable list of every event for the day
  (56 px rows with time + location) and a "+ Add" action in the header. Tapping an event opens the
  event modal as usual.
- Event collection for the grid is pre-grouped into a `Map<dayKey, events[]>` once per render, and
  the calendar now refetches the visible date range (past and future) when navigating.

## Verification (live Home Assistant 2026.4.4)

- Deployed this branch's component to the live HA VM temporarily (backed up DB + component),
  restarted HA, and ran 33 WebSocket/service checks: all passed (event create/update/delete,
  multi-day overlap query, task complete/uncomplete, list item completed true/false, member
  deletion with FK reassignment/detach, weather background upload + cleanup, HA weather entity
  forecast shape).
- Recorded live weather payload exposed two integration details fixed in the frontend parser
  (covered by `frontend/src/hooks/useWeeklyWeather.ha.test.ts`): forecast items omit unit fields
  (units come from the weather entity state attributes) and `precipitation_unit` is `in` on the
  live instance, so precipitation must not always be divided by 25.4.
- Restored the original installed component + restarted HA afterwards; the live instance is back to
  its previous state.
