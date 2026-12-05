# Daily Reset

*A moment for yourself.*

A minimal, privacy-first guided interval timer for short daily routines. It installs as a PWA, works offline, and keeps all data on the device. No accounts, no analytics, no network requests.

## Features

- Five-minute default routine, started with one tap.
- Circular countdown with a colour and label per interval type. The ring expands and contracts during breathing intervals.
- Preparation countdown, pause/resume, skip, restart and stop (with confirmation).
- Sessions pause automatically when the app is backgrounded and never complete in the background.
- Sound cues (Web Audio, no audio files), optional vibration, and Screen Wake Lock during sessions.
- History: streaks, sessions this week, a monthly calendar and recent sessions, all in local time.
- Routine editor, restore default, JSON export/import, clear history.

## Development

Requires Node 22+.

```sh
npm install
npm run dev        # dev server at http://localhost:5173
npm run test       # unit tests (Vitest)
npm run typecheck  # TypeScript, app and config
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ locally
npm run check      # typecheck + tests + build
```

To try it on a phone on the same network, run `npm run dev -- --host`. The service worker, Wake Lock and installation need HTTPS (or localhost), so use the deployed site for a full device test.

## Deployment

The build uses relative asset paths (`base: './'`) and hash routing, so the same `dist/` works at a domain root, under a repository subpath and on any static host, with no extra configuration.

### GitHub Pages

1. Push the repository to GitHub (a public repository gets free Pages hosting).
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy.yml` runs `npm ci`, type checking, tests and the build, then uploads `dist/` and deploys it.

The site is served at `https://<user>.github.io/<repo>/`. Pull requests run the same checks without deploying.

### Root domain or custom domain

Nothing to change. Point the domain at the host. To force an absolute base path anyway, build with `BASE_PATH=/some/path/ npm run build`.

### Cloudflare Pages

Create a Pages project from the repository with build command `npm run build`, output directory `dist`, and environment variable `NODE_VERSION=22`.

## Data and privacy

Everything is stored in `localStorage` under versioned keys:

| Key | Contents |
|---|---|
| `daily-reset:v1:schema` | Schema version |
| `daily-reset:v1:settings` | Settings |
| `daily-reset:v1:routines` | Custom routine (absent when using the default) |
| `daily-reset:v1:history` | Completed sessions |

Malformed data is ignored and replaced with defaults, so corrupt storage can't break the app.

**Browser storage is not permanent.** The user, the browser or the operating system can clear it (for example under storage pressure, or after Safari's inactivity limit for sites that aren't installed). After the first completed session, the app asks the browser to keep its storage persistent, but this isn't guaranteed. Use **Settings → Export data** for backups and to move to another device. Importing replaces the local data.

## Routine

The default routine is defined in `src/routine/defaultRoutine.ts`:

| Phase | Repetitions | Intervals | Total |
|---|---|---|---|
| Stability | 8 | Hold 5 s · Rest 5 s | 80 s |
| Activation | 10 | Pulse 1 s · Rest 2 s | 30 s |
| Release | 12 | Inhale 5 s · Exhale 5 s | 120 s |
| Recovery | 1 | Relax 70 s | 70 s |

Routines are plain data (`src/routine/types.ts`). They're validated before they run and compiled into a flat, timed sequence for the engine. The engine has no knowledge of the default routine.

## iOS limitations

- No background execution: when the app is backgrounded or the screen locks, the session pauses and shows a resume state. Timers and sounds don't continue on a locked screen.
- Sound needs a tap to unlock audio (Start/Resume do this), and the hardware silent switch mutes it.
- The Vibration API isn't available on iOS, so vibration is Android/desktop only.
- Screen Wake Lock needs iOS 16.4+ in Safari and iOS 18.4+ for home-screen apps. Without it, auto-lock applies as usual.

See [docs/device-testing.md](docs/device-testing.md) for the manual test checklist.

## Project structure

```text
src/
  engine/timer.ts      framework-free timer engine
  routine/             data model, default routine, compiler, validation
  storage/             localStorage, settings, history and streaks, backup
  platform/            Web Audio cues, vibration, Screen Wake Lock
  ui/                  formatting, icons, confirmation dialog
  views/               one module per screen
  styles/              tokens.css, base.css, components.css
  app.ts               routing and session lifecycle
tests/                 Vitest unit tests
```
