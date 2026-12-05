import type { CompiledRoutine, CompiledStep } from '../routine/types';

export type TimerStatus = 'idle' | 'preparing' | 'running' | 'paused' | 'completed' | 'stopped';

/**
 * Why the session is paused.
 * - `user`: the pause button.
 * - `hidden`: the page was backgrounded (visibilitychange / pagehide).
 * - `suspended`: the engine detected that execution was frozen without a visibility event
 *   (common on iOS when the screen locks). Time spent suspended is discarded.
 */
export type PauseReason = 'user' | 'hidden' | 'suspended';

export interface TimerSnapshot {
  status: TimerStatus;
  pauseReason: PauseReason | null;
  /** True while the preparation countdown is running or paused. */
  preparing: boolean;
  preparationMs: number;
  /** Current step; null during preparation. */
  step: CompiledStep | null;
  /** Upcoming step; during preparation this is the first step. */
  nextStep: CompiledStep | null;
  intervalDurationMs: number;
  intervalElapsedMs: number;
  intervalRemainingMs: number;
  /** 0..1 progress through the current interval (or preparation). */
  intervalProgress: number;
  sessionElapsedMs: number;
  sessionTotalMs: number;
  /** 0..1 progress through the session, excluding preparation. */
  sessionProgress: number;
  /** Session time jumped over with skip. */
  skippedMs: number;
}

export interface TimerEvents {
  /** Status or pause reason changed. */
  status: (s: TimerSnapshot) => void;
  /** A new interval began (fires for the first interval after preparation, and after skip). */
  step: (s: TimerSnapshot) => void;
  /** The whole seconds remaining in the current interval or preparation changed. */
  second: (s: TimerSnapshot, secondsRemaining: number) => void;
  /** The routine ran to its end. Never fires after stop or a detected suspension. */
  complete: (s: TimerSnapshot) => void;
}

type Scheduler = (fn: () => void, delayMs: number) => () => void;

export interface TimerOptions {
  preparationSeconds?: number;
  /** Monotonic clock in ms. Defaults to performance.now(). */
  now?: () => number;
  /** Schedules the next update. Pass null to drive the engine manually via update() (tests). */
  scheduler?: Scheduler | null;
  /**
   * A gap between updates longer than this is treated as a suspension: the session is
   * paused at the last observed moment instead of jumping ahead (or silently completing).
   */
  maxUpdateGapMs?: number;
}

const defaultScheduler: Scheduler = (fn, delay) => {
  const id = setTimeout(fn, delay);
  return () => clearTimeout(id);
};

/**
 * Timestamp-based interval timer.
 *
 * The session is a single timeline: [preparation][step 0][step 1]…  Position on the
 * timeline is derived from a monotonic clock (`accumulated + now - anchor`), so ticks
 * can be late or irregular without accumulating drift.
 */
export class IntervalTimer {
  private readonly compiled: CompiledRoutine;
  private readonly prepMs: number;
  private readonly now: () => number;
  private readonly scheduler: Scheduler | null;
  private readonly maxGapMs: number;
  private readonly listeners: { [K in keyof TimerEvents]: Set<TimerEvents[K]> } = {
    status: new Set(),
    step: new Set(),
    second: new Set(),
    complete: new Set(),
  };

  private status: TimerStatus = 'idle';
  private pauseReason: PauseReason | null = null;
  /** Timeline position (ms) at the moment of `anchor`. */
  private accumulated = 0;
  /** Clock value when the timer last started running; null when not running. */
  private anchor: number | null = null;
  private lastUpdate: number | null = null;
  private skipped = 0;
  private cancelTick: (() => void) | null = null;
  /** -1 = preparation, -2 = nothing emitted yet. */
  private emittedStep = -2;
  private emittedSecond = -1;

  constructor(compiled: CompiledRoutine, options: TimerOptions = {}) {
    if (compiled.steps.length === 0 || compiled.totalMs <= 0) {
      throw new Error('Cannot run an empty routine.');
    }
    this.compiled = compiled;
    this.prepMs = Math.max(0, Math.round((options.preparationSeconds ?? 0) * 1000));
    this.now = options.now ?? (() => performance.now());
    this.scheduler = options.scheduler === undefined ? defaultScheduler : options.scheduler;
    this.maxGapMs = options.maxUpdateGapMs ?? 2500;
  }

  on<K extends keyof TimerEvents>(event: K, fn: TimerEvents[K]): () => void {
    this.listeners[event].add(fn);
    return () => this.listeners[event].delete(fn);
  }

  get currentStatus(): TimerStatus {
    return this.status;
  }

  get isActive(): boolean {
    return this.status === 'preparing' || this.status === 'running';
  }

  get isFinished(): boolean {
    return this.status === 'completed' || this.status === 'stopped';
  }

  start(): void {
    if (this.isActive || this.status === 'paused') return;
    this.reset();
    this.run();
  }

  pause(reason: PauseReason = 'user'): void {
    if (!this.isActive) return;
    this.accumulated = this.position();
    this.anchor = null;
    this.halt();
    this.setStatus('paused', reason);
  }

  resume(): void {
    if (this.status !== 'paused') return;
    this.run();
  }

  restart(): void {
    this.halt();
    this.reset();
    this.run();
  }

  stop(): void {
    if (this.status === 'idle' || this.isFinished) return;
    if (this.anchor !== null) this.accumulated = this.position();
    this.anchor = null;
    this.halt();
    this.setStatus('stopped', null);
  }

  /** Jump to the start of the next interval (or end preparation). Keeps the paused state. */
  skip(): void {
    if (!this.isActive && this.status !== 'paused') return;
    const pos = this.position();
    let target: number;
    if (pos < this.prepMs) {
      target = this.prepMs;
    } else {
      const step = this.stepAt(pos - this.prepMs);
      target = this.prepMs + step.endMs;
      this.skipped += target - pos;
    }
    this.accumulated = target;
    if (target >= this.endMs) {
      this.complete();
      return;
    }
    if (this.anchor !== null) this.anchor = this.now();
    this.lastUpdate = this.anchor;
    this.update();
  }

  /** Recompute state from the clock and emit events. Called by the scheduler, or manually in tests. */
  update(): void {
    if (this.status === 'paused') {
      // Still emit step changes caused by skip while paused.
      this.emitProgress(this.snapshot());
      return;
    }
    if (!this.isActive || this.anchor === null) return;

    const t = this.now();
    if (this.lastUpdate !== null && t - this.lastUpdate > this.maxGapMs) {
      // Execution was frozen. Rewind to the last moment we know we were running.
      this.accumulated = Math.min(this.endMs, this.accumulated + (this.lastUpdate - this.anchor));
      this.anchor = null;
      this.halt();
      this.setStatus('paused', 'suspended');
      return;
    }
    this.lastUpdate = t;

    const pos = this.position();
    if (pos >= this.endMs) {
      this.complete();
      return;
    }
    const nextStatus: TimerStatus = pos < this.prepMs ? 'preparing' : 'running';
    if (nextStatus !== this.status) this.setStatus(nextStatus, null);
    this.emitProgress(this.snapshot());
    this.scheduleNext();
  }

  snapshot(): TimerSnapshot {
    const pos = this.position();
    const total = this.compiled.totalMs;
    const preparing = pos < this.prepMs;
    const sessionElapsed = Math.min(total, Math.max(0, pos - this.prepMs));

    let step: CompiledStep | null = null;
    let nextStep: CompiledStep | null;
    let duration: number;
    let elapsed: number;

    if (preparing) {
      nextStep = this.compiled.steps[0] ?? null;
      duration = this.prepMs;
      elapsed = pos;
    } else {
      step = this.stepAt(sessionElapsed);
      nextStep = this.compiled.steps[step.index + 1] ?? null;
      duration = step.durationMs;
      elapsed = Math.min(duration, sessionElapsed - step.startMs);
    }

    return {
      status: this.status,
      pauseReason: this.pauseReason,
      preparing,
      preparationMs: this.prepMs,
      step,
      nextStep,
      intervalDurationMs: duration,
      intervalElapsedMs: elapsed,
      intervalRemainingMs: Math.max(0, duration - elapsed),
      intervalProgress: duration > 0 ? elapsed / duration : 1,
      sessionElapsedMs: sessionElapsed,
      sessionTotalMs: total,
      sessionProgress: sessionElapsed / total,
      skippedMs: this.skipped,
    };
  }

  dispose(): void {
    this.halt();
    for (const set of Object.values(this.listeners)) set.clear();
  }

  // ── internals ────────────────────────────────────────────────────────────

  private get endMs(): number {
    return this.prepMs + this.compiled.totalMs;
  }

  private position(): number {
    const running = this.anchor === null ? 0 : this.now() - this.anchor;
    return Math.min(this.endMs, this.accumulated + running);
  }

  private stepAt(sessionMs: number): CompiledStep {
    const steps = this.compiled.steps;
    let lo = 0;
    let hi = steps.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (steps[mid]!.startMs <= sessionMs) lo = mid;
      else hi = mid - 1;
    }
    // At the exact end of a step we are in the next one; at the session end, stay on the last.
    return steps[lo]!;
  }

  private reset(): void {
    this.accumulated = 0;
    this.anchor = null;
    this.lastUpdate = null;
    this.skipped = 0;
    this.emittedStep = -2;
    this.emittedSecond = -1;
    this.pauseReason = null;
  }

  private run(): void {
    this.anchor = this.now();
    this.lastUpdate = this.anchor;
    const status: TimerStatus = this.accumulated < this.prepMs ? 'preparing' : 'running';
    this.setStatus(status, null);
    this.update();
  }

  private complete(): void {
    this.accumulated = this.endMs;
    this.anchor = null;
    this.halt();
    this.setStatus('completed', null);
    const snap = this.snapshot();
    this.listeners.complete.forEach((fn) => fn(snap));
  }

  private halt(): void {
    this.cancelTick?.();
    this.cancelTick = null;
  }

  private scheduleNext(): void {
    if (!this.scheduler) return;
    this.halt();
    // Wake up just after the next whole-second boundary, but at least every 250 ms.
    const remaining = this.snapshot().intervalRemainingMs;
    const toBoundary = remaining % 1000 || 1000;
    const delay = Math.min(250, Math.max(16, toBoundary + 2));
    this.cancelTick = this.scheduler(() => this.update(), delay);
  }

  private setStatus(status: TimerStatus, reason: PauseReason | null): void {
    if (status === this.status && reason === this.pauseReason) return;
    this.status = status;
    this.pauseReason = reason;
    const snap = this.snapshot();
    this.listeners.status.forEach((fn) => fn(snap));
  }

  private emitProgress(snap: TimerSnapshot): void {
    const stepId = snap.preparing ? -1 : (snap.step?.index ?? -2);
    if (stepId !== this.emittedStep) {
      this.emittedStep = stepId;
      this.emittedSecond = -1;
      if (stepId >= 0) this.listeners.step.forEach((fn) => fn(snap));
    }
    const seconds = Math.ceil(snap.intervalRemainingMs / 1000);
    if (seconds !== this.emittedSecond) {
      this.emittedSecond = seconds;
      this.listeners.second.forEach((fn) => fn(snap, seconds));
    }
  }
}
