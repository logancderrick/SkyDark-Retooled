# Changelog

All notable changes to Skydark Family Calendar are documented here.

## [1.0.5] - 2026-12-22

- Panel frontend: Vite now emits a content-hashed entry (`assets/main-<hash>.js`) instead of the stable `assets/main.js`, so browsers holding an old cached bundle pick up the new UI after a normal refresh instead of needing a cache clear
- Tests: new `panelAssets.test.ts` checks the committed `www/index.html` references the hashed entry and that every referenced asset exists

## [1.0.4] - 2026-12-18

- Calendar month view: never clips a chip mid-height; consistent "View all N" footer always shows the day's total event count; adjacent-month dates clearly muted
- Calendar week view: day columns fill wide screens (no dead gap on 1080p/1920); event chips use the month-view pastel tint + colored left stripe + `time · title`, readable in light and dark
- Add Task drawer: Title is now the first field and the emoji picker is collapsed behind a trigger; Save/Cancel/Delete actions pinned in sticky drawer footers for Task, Event, Reward and Add Profile forms
- Centered modals (Create list, Delete list, etc.) now use an X close button instead of a back arrow; modal `rightAction` preserved
- Phone layout: compact single-row header, demo chip moved into an in-flow bar, horizontally scrollable weather forecast strip, bottom clearance so the FAB no longer covers calendar cells, task delete, or reward actions
- HA sidebar toggle only renders inside a Home Assistant iframe and is hidden on phones
- Tests: new Modal, TaskModal, Header, hideHaChrome and MonthView regression tests

## [1.0.3] - 2026-12-18

- Calendar weather hero: new ultra-wide cover artwork (`weather-hero-bg.webp`, 1920x195) — one continuous sunset-lake painting with the whole family and all pets in a row on the right (generated with meta/muse-image-2 via OpenRouter using the original painting as reference), open lake and sun behind the weather text on the left; no collage seam, everyone fully visible
- Expanded weather card and the photo lightbox keep the original `weather-card-bg.webp` painting

## [1.0.2] - 2026-12-18

- First-load error: partial data-fetch failures now show a dismissible "partially loaded" notice (Retry / Dismiss) instead of the red "SkyDark data is unavailable" alert; the hard alert only appears on a real connection failure (or when every request fails), and the auto-retry no longer drops the HA connection on partial failures
- Calendar dashboard: slimmer header, compact weather hero with an expandable full forecast card, and a new panoramic hero cover image (`weather-hero-bg.webp`, painted sunset plate + original family artwork) so the artwork is visible without cropping anyone; tap the photo button for the full-size lightbox
- Month grid: denser cells (32 px date control, 36 px event chips, 13 px titles, inline event-count badge, 3-chip preview, at least one chip on busy days), plus a new "6 weeks" calendar view next to "4 weeks"
- Weather tiles: spread evenly with readable hi/lo temperatures
- Settings: phone tab strip edge-fade scroll hint
- Polish: icon + CTA empty states on Rewards / Photos / Cameras, theme-aware ErrorBoundary, demo banner moved to top-center, 10-11 px labels raised to 12 px

## [1.0.1] - unreleased

- Docs accuracy pass: fix weather-background and HA-URL documentation to match real behavior
- Pin HACS and hassfest CI actions to full commit SHAs and add least-privilege permissions
- Add repo hygiene: CODEOWNERS, issue/PR templates, Dependabot, LICENSE, changelog
- Add integration manifest categories and metadata

## [1.0.0] - initial release

- Initial fork release of SkyDark as Skydark Family Calendar
