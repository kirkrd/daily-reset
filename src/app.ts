import { IntervalTimer } from './engine/timer';
import { SoundCues } from './platform/audio';
import { Haptics } from './platform/haptics';
import { ScreenWakeLock } from './platform/wakeLock';
import { compileRoutine } from './routine/compile';
import type { CompiledRoutine, Routine } from './routine/types';
import { validateRoutine } from './routine/validate';
import { appendSession, computeStats, loadHistory, type SessionRecord, type Stats } from './storage/history';
import { clearRoutines, loadActiveRoutine, saveRoutines } from './storage/routines';
import { ensureSchema } from './storage/schema';
import { loadSettings, saveSettings, type Settings } from './storage/settings';

export type Route = 'home' | 'history' | 'settings' | 'routine' | 'session' | 'complete';
type PageRoute = Exclude<Route, 'session' | 'complete'>;

/** A view renders into the root element and returns a cleanup function. */
export type View = (root: HTMLElement, app: App) => () => void;

export interface CompletedSession {
  record: SessionRecord;
  stats: Stats;
}

const HASH_ROUTES: Record<string, PageRoute> = {
  '': 'home',
  '#/': 'home',
  '#/history': 'history',
  '#/settings': 'settings',
  '#/routine': 'routine',
};

export class App {
  routine: Routine;
  compiled: CompiledRoutine;
  readonly audio = new SoundCues();
  readonly haptics = new Haptics();
  readonly wakeLock = new ScreenWakeLock();
  settings: Settings;
  timer: IntervalTimer | null = null;
  lastCompleted: CompletedSession | null = null;
  updateAvailable: (() => void) | null = null;

  private route: Route = 'home';
  private cleanup: (() => void) | null = null;
  private sessionCleanup: (() => void) | null = null;
  private readonly systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly announcer: HTMLElement;

  constructor(
    private readonly root: HTMLElement,
    private readonly views: Record<Route, View>,
    private readonly defaultRoutine: Routine,
  ) {
    ensureSchema();
    this.routine = loadActiveRoutine(defaultRoutine);
    this.compiled = compileRoutine(this.routine);
    this.settings = loadSettings();
    this.applySettings();

    this.announcer = document.createElement('div');
    this.announcer.className = 'visually-hidden';
    this.announcer.setAttribute('aria-live', 'polite');
    this.announcer.setAttribute('role', 'status');
    document.body.append(this.announcer);

    window.addEventListener('hashchange', () => this.syncFromHash());
    this.syncFromHash();
  }

  get currentRoute(): Route {
    return this.route;
  }

  get isCustomRoutine(): boolean {
    return this.routine !== this.defaultRoutine;
  }

  /** User setting or OS preference. */
  get reducedMotion(): boolean {
    return this.settings.reduceMotion || this.systemReducedMotion.matches;
  }

  stats(): Stats {
    return computeStats(loadHistory());
  }

  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.applySettings();
  }

  /** Reload everything from storage, e.g. after importing a backup. */
  reloadFromStorage(): void {
    this.settings = loadSettings();
    this.applySettings();
    this.routine = loadActiveRoutine(this.defaultRoutine);
    this.compiled = compileRoutine(this.routine);
  }

  /** Validate and persist a custom routine. Returns validation errors, or [] on success. */
  saveRoutine(routine: Routine): string[] {
    const result = validateRoutine(routine);
    if (!result.ok) return result.errors;
    if (!saveRoutines([result.routine])) return ['Could not save. Browser storage may be full or disabled.'];
    this.routine = result.routine;
    this.compiled = compileRoutine(this.routine);
    return [];
  }

  restoreDefaultRoutine(): void {
    clearRoutines();
    this.routine = this.defaultRoutine;
    this.compiled = compileRoutine(this.routine);
  }

  /** Polite screen-reader announcement for important changes (not every second). */
  announce(message: string): void {
    // Clearing first makes repeated identical messages announce again.
    this.announcer.textContent = '';
    requestAnimationFrame(() => (this.announcer.textContent = message));
  }

  /** Navigate between top-level pages (these are reflected in the URL hash). */
  go(route: PageRoute): void {
    const hash = route === 'home' ? '#/' : `#/${route}`;
    if (location.hash !== hash) location.hash = hash;
    else this.render(route);
  }

  /** Must be called from a tap handler so audio can unlock on iOS. */
  startSession(): void {
    this.audio.unlock();
    this.endSession();

    const timer = new IntervalTimer(this.compiled, { preparationSeconds: this.settings.preparationSeconds });
    this.timer = timer;
    let lastPhase = -1;

    const offs = [
      timer.on('status', (s) => {
        if (s.status === 'preparing' || s.status === 'running') {
          if (this.settings.wakeLock) void this.wakeLock.acquire();
        } else {
          void this.wakeLock.release();
        }
        if (s.status === 'paused') this.announce('Paused');
      }),
      timer.on('step', (s) => {
        const step = s.step;
        if (!step) return;
        if (step.index === 0) {
          this.audio.sessionStart();
          this.haptics.sessionStart();
        } else {
          this.audio.intervalStart(step.interval);
          this.haptics.intervalStart(step.interval);
        }
        if (step.phaseIndex !== lastPhase) {
          lastPhase = step.phaseIndex;
          this.announce(`${step.phaseName}. ${step.interval.label}`);
        }
      }),
      timer.on('second', (s, remaining) => {
        if (s.status === 'paused' || remaining < 1 || remaining > 3) return;
        if (s.preparing) this.audio.preparationTick();
        else if (s.intervalDurationMs >= 10_000) this.audio.countdownTick();
      }),
      timer.on('complete', (s) => {
        this.audio.complete();
        this.haptics.complete();
        const record = appendSession({
          routineId: this.routine.id,
          routineName: this.routine.name,
          durationSeconds: Math.round(s.sessionTotalMs / 1000),
          skippedSeconds: Math.round(s.skippedMs / 1000),
        });
        // Ask the browser not to evict our data under storage pressure (best effort).
        void navigator.storage?.persist?.().catch(() => false);
        this.lastCompleted = { record, stats: this.stats() };
        this.endSession();
        this.render('complete');
        this.announce('Session complete');
      }),
    ];

    // Backgrounding pauses the session. On iOS, pagehide/visibilitychange are the only
    // reliable signals; anything they miss is caught by the engine's suspension check.
    const onHide = () => {
      if (document.visibilityState === 'hidden') timer.pause('hidden');
    };
    const onPageHide = () => timer.pause('hidden');
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);

    this.sessionCleanup = () => {
      offs.forEach((off) => off());
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      timer.dispose();
      void this.wakeLock.release();
    };

    this.render('session');
    timer.start();
  }

  /** Abandon the current session without recording it. */
  stopSession(): void {
    this.timer?.stop();
    this.endSession();
    this.go('home');
  }

  private endSession(): void {
    this.sessionCleanup?.();
    this.sessionCleanup = null;
    this.timer = null;
  }

  private applySettings(): void {
    this.audio.configure(this.settings.soundEnabled, this.settings.volume);
    this.haptics.configure(this.settings.vibration);
    document.documentElement.toggleAttribute('data-reduce-motion', this.settings.reduceMotion);
  }

  private syncFromHash(): void {
    // An active session owns the screen; browser back doesn't tear it down.
    if (this.timer) return;
    this.render(HASH_ROUTES[location.hash] ?? 'home');
  }

  render(route: Route): void {
    this.cleanup?.();
    this.route = route;
    this.root.replaceChildren();
    this.root.dataset.route = route;
    this.cleanup = this.views[route](this.root, this);
    window.scrollTo(0, 0);
  }
}
