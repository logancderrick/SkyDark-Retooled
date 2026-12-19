# SkyDark-Retooled - agent notes

## What this is
Home Assistant custom integration `skydark_calendar` (Python) plus a React/Vite wall-display frontend, shipped via
HACS from GitHub `logancderrick/SkyDark-Retooled`. Runs on HAOS at 192.168.1.103 (wall tablet + phones).

## Repo map
- `custom_components/skydark_calendar/` integration: `database.py` (SQLite + migrations), `services.py`,
  `websocket_api.py`, `http_views.py`, `photo_media.py`, `calendar.py`, `sensor.py`, `config_flow.py`
- `custom_components/skydark_calendar/www/` built frontend bundle, committed (HACS serves it)
- `frontend/` Vite + React + TS source (`src/views`, `src/lib/haConnection.ts`); `tests/` pytest for the integration
- `.github/workflows/` CI (security scans, frontend, python), HACS and hassfest checks; `docs/`, `CHANGELOG.md`

## Do not open / touch
`frontend/node_modules/`, `package-lock.json`, `custom_components/skydark_calendar/www/assets/` (minified build;
regenerate it, never edit), `HANDOFF.md` (untracked scratch).

## Commands (verified)
- Typecheck: `cd frontend && npx tsc -b`
- Test (narrow): `cd frontend && npx vitest run <file>`; Python: `python -m pytest tests/<file> -q` (pytest is not
  installed in the agent container; CI runs it; ask before installing)
- Build the bundle after any frontend change: `cd frontend && npm run build`, then commit `www/` with the change.
- Never run unless asked: deploys to HA, `ha core restart`, HACS releases/tags.

## Baseline (refresh after big merges)
- At `3a32edc` (2026-12-18): `tsc -b` clean; `vitest run src/views/PhotosView.test.tsx` 2 passed. Per HANDOFF:
  full vitest 54 passed, pytest 26 passed.

## Tier 2 areas (need a plan before and a review after)
- `photo_media.py`, `services.py` (`upload_photo`), `http_views.py`: file reads/serving; path and MIME checks.
- `database.py`: schema migrations (`user_version`, pre-migration backup) on users' live data.
- `websocket_api.py`, settings/PIN: who may change what (do not blanket `require_admin`; non-admin tablets).
- `frontend/vite.config.ts` token guard and `.github/workflows/`: keep HA tokens out of builds and history.
- `manifest.json` version, releases/tags, anything that reaches HA via HACS.

## Conventions
- Store and compare timestamps as datetimes; use HA-local dates for "today". Tailwind uses a custom `phone` screen.
- Touch targets >= 44px; check phone (390x844), desktop and TV sizes (visual-check skill, `npm run dev:demo`).

## Git / deploy workflow
- Flow: feature branch from `main` -> merge `--no-ff` into `test` -> checks on `test` (tsc -b, vitest, `npm run build`)
  -> promote `test` to `main` only with the user's yes -> merge `main` back into `test`.
- `main` is what HACS installs from once a release is tagged; bump `manifest.json` + CHANGELOG and tag only when
  asked. Deploying to HA = tag + HACS update + `ha core restart` (log it in unraid_admin/ops-log.md).
- HA access goes through the Unraid host (read /workspace/projects/unraid_admin/AGENTS.md first);
  `~/.config/ha/token` is stale (401).

## Gotchas
- Vite inlines every `import.meta.env.VITE_*` at build time: never put a real HA token in `.env.local` for a build.
- A frontend change is not shipped until `www/` is rebuilt and committed; HA may need a hard refresh to show it.
