# Daily Reset — agent notes

Privacy-first PWA interval timer. Vanilla TypeScript + Vite + vite-plugin-pwa. No frameworks, no backend, no analytics, no external requests. Keep it that way; don't add runtime dependencies.

## Commands

- `npm run dev` — dev server
- `npm run check` — typecheck (app + config), tests, production build. Run before committing.
- `npm run build && npm run preview` — check the production build and service worker locally.
- `npm run icons` — regenerate PNG icons from `public/icon.svg` (needs `rsvg-convert`)

## Layout

- `src/routine/` — data model (`types.ts`), default routine, `compileRoutine` (phases × reps × intervals → flat timed steps), `validateRoutine`. `Interval.breath` (`in`/`out`) is an extension that drives the ring animation.
- `src/engine/timer.ts` — framework-free `IntervalTimer`. No DOM access; clock and scheduler are injectable.
- `src/storage/` — localStorage (keys prefixed `daily-reset:v1:`), settings, custom routines, history, streak stats, local-date helpers, schema version, JSON backup (`parseBackup` is pure and validates everything).
- `src/platform/` — Web Audio cues, vibration, Screen Wake Lock.
- `src/ui/dialog.ts` — confirmation dialogs on native `<dialog>`. Every destructive action goes through it.
- `src/app.ts` — wiring: routing, session lifecycle, background handling, recording completions.
- `src/views/` — one function per screen; each renders into the root and returns a cleanup.

## Conventions and decisions

- The routine is data. Never special-case the default routine in the engine or views.
- Timing is a single timeline `[preparation][step 0][step 1]…`; position = `accumulated + now - anchor` on `performance.now()`. Never decrement counters per tick.
- Backgrounding pauses (`visibilitychange` hidden / `pagehide`). Gaps between engine updates > 2.5 s are treated as a suspension: rewind to the last observed update and pause with reason `suspended`. A session must never complete while the page wasn't running.
- Only the engine's `complete` event writes history. Stop never records. Skipped time is stored as `skippedSeconds`; skipped sessions still count as completed.
- History records store `date` (local `YYYY-MM-DD` at completion time). Streaks count distinct dates, so several sessions in a day count once. A streak stays alive until the end of today. Weeks start on Monday.
- Service worker uses `registerType: 'prompt'`: an update is only applied from the home screen pill, never mid-session.
- iOS: audio must be unlocked inside a tap (`app.audio.unlock()` in Start/Resume/Restart handlers). The mute switch silences Web Audio. Wake Lock in home-screen apps needs iOS 18.4+.
- Vite `base` is `./` (relative) and routing is hash-based, so one build works at a root domain, a GitHub Pages subpath and Cloudflare Pages. Don't introduce path-based routes or absolute asset URLs.
- Design tokens are CSS custom properties in `src/styles/tokens.css`. Interval colours come from `data-type` → `--accent`.
- Reduced motion = OS preference OR the in-app setting (`app.reducedMotion`; CSS uses `:root[data-reduce-motion]`).
- Screen readers: the countdown is not live. Announce only phase changes, pause and completion via `app.announce()`.
- Import replaces local data (it doesn't merge). Invalid entries in a backup are skipped and counted.
- Tests run with `TZ=Europe/Stockholm` (set in `vitest.config.ts`) and an in-memory `localStorage` (`tests/setup.ts`).
- Manual device checks: `docs/device-testing.md`.
