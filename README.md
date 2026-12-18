# Skydark Family Calendar

A full-screen family command center for Home Assistant — calendar, tasks, lists, meals, rewards, photos, sleep mode, live cameras, and a rich weather dashboard all in one panel.

[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Custom%20Integration-41BDF5?logo=home-assistant&logoColor=white)](https://www.home-assistant.io/)
[![HACS](https://img.shields.io/badge/HACS-Custom%20Repository-41BDF5)](https://hacs.xyz/)
[![Version](https://img.shields.io/badge/version-1.0.1-blue)](https://github.com/logancderrick/SkyDark-Retooled/releases)

> **This is [Logan's fork](https://github.com/logancderrick/SkyDark-Retooled) of [SkyDark by HunterJacobs](https://github.com/HunterJacobs/SkyDark).** The integration ID (`skydark_calendar`) is unchanged so existing installs can migrate. The UI and feature set have been significantly extended — custom weather backgrounds, sleep/screensaver mode, improved camera previews, and more.

---

## Features

| Area | What it does |
|------|--------------|
| **Calendar** | 4-week / week / day views with touch-friendly day cells that scroll internally, a day detail panel for busy days, HA calendar entity merging with per-source colors, persisted create/edit/delete |
| **Weather card** | Uses your Home Assistant `weather.*` entity (forecast + current conditions) with an optional Open-Meteo fallback; custom background image, animated ambient effects, 9-day forecast. Shows an explicit "unavailable" state instead of fake data when offline |
| **Camera preview** | Live camera strip on the calendar dashboard; configures up to 2 `camera.*` entities that rotate on a timer |
| **Tasks / Chores** | Per-person tasks, routine frequencies, completion tracking (complete + uncomplete), points system |
| **Lists** | Grocery and custom lists; items persist through Home Assistant services |
| **Rewards** | Points and reward redemption per family member |
| **Photos** | Family photo upload (downscaled/compressed in the browser before upload), full-screen sleep-mode slideshow |
| **Sleep mode** | Screensaver with rotating photo backgrounds (shuffles every 60 s), rotating live camera card, and live weather overlay |
| **Cameras** | Full camera tab — WebRTC when HA exposes it (e.g. go2rtc), else HLS, then MJPEG fallback; fullscreen tap |
| **Settings** | Family profiles, PIN UI lock, feature toggles, remote calendar config, camera entity config, weather background upload (stored in HA media) |

Data is stored locally in your HA config as SQLite. No cloud dependency.

---

## Forking This Repo?

**[→ See SETUP.md](SETUP.md)** for instructions on:
- Configuring your Home Assistant URL (local IP, localhost, or public domain)
- Setting up the frontend development environment
- Building and deploying to your own HA instance
- Customizing defaults for your family

**[→ See HA_URL_CONFIGURATION.md](HA_URL_CONFIGURATION.md)** for:
- How to set a custom HA instance URL in the app
- Switching between different HA instances
- Configuring for reverse proxies or custom domains

Additional design notes and the HACS submission checklist live in **[docs/](docs/)**.

---

## Install via HACS (recommended)

1. Open **HACS** → **Integrations** → **⋮ Custom repositories**
2. Add **`https://github.com/logancderrick/SkyDark-Retooled`** — category **Integration**
3. Search for **Skydark Family Calendar** and install
4. **Restart Home Assistant**
5. Go to **Settings → Devices & Services → Add Integration → Skydark Family Calendar**
6. Open **Skydark Calendar** from the HA sidebar

> **Migrating from the upstream repo?** Switch the HACS custom repository URL to this fork to receive updates here. The integration domain (`skydark_calendar`) is the same so your existing data is preserved.

---

## Manual install

1. Download this repo as a ZIP from the [latest release](https://github.com/logancderrick/SkyDark-Retooled/releases/latest)
2. Extract and copy `custom_components/skydark_calendar/` into your HA `config/custom_components/` directory
3. Restart Home Assistant
4. Add **Skydark Family Calendar** in **Settings → Devices & Services**

The panel is served at `/skydark`.

---

## Configuration

Skydark is configured entirely through the Home Assistant UI — **Settings → Devices & Services → Skydark Family Calendar**. There are no `configuration.yaml` options.

> **Do not** add a `skydark_calendar:` block to `configuration.yaml`. Any keys there are ignored and HA may show a repair warning. If you see that warning, remove the block and restart HA.

### Configuration

All configuration is done through Home Assistant:

1. **Settings → Devices & Services → Skydark Family Calendar**
   - Set family name, weather entity, remote calendars, and camera previews
   - Editble anytime via **Options**

2. **Settings tab inside SkyDark panel**
   - Per-user settings (profiles, display, locks, feature toggles)
   - Configure all calendar sources, colors, and display names

See [SETUP.md](SETUP.md) for detailed configuration instructions.

### Weather

SkyDark uses the `weather.*` entity selected during setup (or in **Settings → Devices & Services → Skydark Family Calendar → Options**) for current conditions and the daily forecast. If no weather entity is configured (or it fails), the panel falls back to Open-Meteo using the optional ZIP code in **Settings → General → Display** (or device geolocation). When neither source is reachable it shows "Weather unavailable" rather than sample data.

### Weather card background

Customize the weather card background directly in the app!

**Settings → Display → Weather Card** — upload a PNG or JPG image (compressed in the browser; the server caps decoded images at 15 MB). The image is stored in Home Assistant media (`Calendar Images`) and only its URL is saved in settings.

See [WEATHER_CARD_BACKGROUND.md](WEATHER_CARD_BACKGROUND.md) for tips on choosing images, recommended sizes, and best practices.

### Live cameras (UniFi Protect)

SkyDark uses the same camera entities and streams as the Home Assistant frontend. For **UniFi Protect**, HA expects **RTSP(S) live streams** to be enabled on each camera: Protect → **Devices** → camera → **Settings** → **Share Livestream** → enable at least one stream. Details: [Home Assistant — UniFi Protect camera streams](https://www.home-assistant.io/integrations/unifiprotect/#camera-streams).

---

## Services

Skydark registers HA services for automation:

| Service | Description |
|---------|-------------|
| `skydark_calendar.add_event` / `update_event` / `delete_event` | Create, update, or delete a calendar event |
| `skydark_calendar.add_task` / `update_task` / `complete_task` / `uncomplete_task` / `delete_task` | Task management |
| `skydark_calendar.create_list` / `delete_list` / `add_list_item` / `delete_list_item` / `set_list_item_completed` | List management |
| `skydark_calendar.add_meal_recipe` / `add_meal` / `update_meal` / `delete_meal` | Meal planner |
| `skydark_calendar.add_points` / `add_reward` / `delete_reward` / `redeem_reward` | Rewards |
| `skydark_calendar.send_notification` | Push notification to the panel |
| `skydark_calendar.upload_photo` | Add a photo to the panel |

Full service schemas are available in **Settings → Devices & Services → Skydark Family Calendar → Services**.

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| **White screen / 403 on open** | Restart Home Assistant fully after installing or updating |
| **"Does not support configuration via YAML"** | Remove `skydark_calendar:` from `configuration.yaml`, then restart HA |
| **Camera streams 403** | Ensure you are logged into HA in the same browser; the panel sends Bearer tokens for HLS and camera tokens for MJPEG |
| **Old UI showing after HACS update** | Unregister the HA service worker in browser DevTools → Application → Service Workers, then refresh |
| **Font or layout console warnings** | Usually from the HA browser sandbox — generally harmless |

---

## Repository structure

| Part | Path | Tech |
|------|------|------|
| Backend integration | `custom_components/skydark_calendar/` | Python, HA integration API |
| Frontend app | `frontend/` | React, TypeScript, Vite, Tailwind CSS |
| WebSocket API | `frontend/src/lib/skyDarkApi.ts` ↔ `websocket_api.py` | `skydark_calendar/*` WS commands |
| Local database | `custom_components/skydark_calendar/database.py` | SQLite via `config/skydark_calendar/` |
| Built frontend | `custom_components/skydark_calendar/www/` | Output of `npm run build` |

---

## Security and privacy

- Panel data (calendar events, chores, lists, photos, points, settings) is stored in Home Assistant's config directory (`config/skydark_calendar/skydark_calendar.db`) and media files in `media/Calendar Images`. All access goes through your Home Assistant user session; there is no separate cloud account.
- The WebSocket commands and services are available to any authenticated Home Assistant user (not only admins), so use HA's user/permission model if you need to restrict access to the panel. The built-in **PIN lock** is a client-side convenience lock for a shared wall display — it is not a server-side security boundary.
- By default weather is fetched from Home Assistant. The Open-Meteo fallback sends the configured ZIP code / device coordinates directly from the browser to `api.open-meteo.com` / `api.zippopotam.us`; configure a weather entity if the panel must stay fully local.
- Photos and the weather background image are stored in Home Assistant media; uploaded photos are resized in the browser and capped server-side at 15 MB per image.

## Development

Prerequisites: Node.js 20+ (frontend) and Python 3.11+ (backend tests).

```bash
cd frontend
npm install
npm run dev:demo    # local demo with sample data, no HA needed
npm test            # Vitest unit tests
npx tsc -b          # typecheck
npm run build       # build → custom_components/skydark_calendar/www/
```

Backend tests (plain pytest, no Home Assistant install needed):

```bash
python -m pytest tests -q
```

CI (`.github/workflows/ci.yaml`) runs the typecheck, unit tests, production build and Python tests on every pull request.

See [CONTRIBUTING.md](CONTRIBUTING.md) for full architecture notes, environment setup, and PR guidelines.

---

## License

MIT — see [LICENSE](LICENSE). This fork keeps the original [SkyDark by HunterJacobs](https://github.com/HunterJacobs/SkyDark) copyright and MIT license terms.

## Attribution

- **Original project:** [SkyDark by HunterJacobs](https://github.com/HunterJacobs/SkyDark) — the foundation this fork builds on
- **This fork:** [logancderrick/SkyDark-Retooled](https://github.com/logancderrick/SkyDark-Retooled) — maintained for the Derrick household; issues and PRs welcome

If Skydark helps your household, a ⭐ on either repo helps others find it.
