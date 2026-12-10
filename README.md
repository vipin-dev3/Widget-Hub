# PocketVault — Offline Modular Widget Studio (PWA)

PocketVault is a mobile-first, installable **Progressive Web App (PWA)** designed as an extensible **Modular Micro-App & Widget Studio** with Neo-Swiss editorial minimalism and 100% offline capability via Workbox precaching and IndexedDB.

## Included Modules

1. **Tasks & Alarms (`todo-alarm`)** — Offline to-do list with quick-add & expandable task composer, `Normal`/`High`/`Urgent` priority tags, 3-state alert modes (`Silent`, `In-App Reminder`, `System Alarm`), Tier 1 Web Audio bell chime + full-screen snooze/dismiss overlay, and Tier 2 Android Clock Intent URI handoff (`android.intent.action.SET_ALARM`) with automatic clipboard & `.ics` calendar fallback.
2. **Focus Cadence (`focus-timer`)** — Offline Pomodoro & deep-work interval timer (`25m`, `5m`, `50m`, `Custom`) with Web Audio completion chimes and persisted interval history.
3. **Quick Vault Notes (`quick-vault-notes`)** — Offline scratchpad text notes and interactive checklist cards with pinning, category tags, and instant search.

## Extensible Architecture

Register any new widget by appending a 6-line object to `src/core/widgetRegistry.js`. Each widget receives `{ widgetId, onUpdateSummary }` and persists state to an isolated IndexedDB object store via `src/core/db.js`, with full JSON backup/restore portability in `DataBackupModal.jsx`.

## Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview -- --host
```
