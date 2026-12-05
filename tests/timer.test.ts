import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntervalTimer, type TimerOptions } from '../src/engine/timer';
import { compileRoutine } from '../src/routine/compile';
import { DEFAULT_ROUTINE } from '../src/routine/defaultRoutine';
import type { Routine } from '../src/routine/types';

const small: Routine = {
  id: 'r',
  name: 'R',
  phases: [
    {
      id: 'a',
      name: 'A',
      repetitions: 2,
      intervals: [
        { id: 'on', label: 'On', durationSeconds: 3, type: 'active' },
        { id: 'off', label: 'Off', durationSeconds: 2, type: 'rest' },
      ],
    },
    { id: 'b', name: 'B', repetitions: 1, intervals: [{ id: 'relax', label: 'Relax', durationSeconds: 4, type: 'recovery' }] },
  ],
};

function setup(routine = small, opts: TimerOptions = {}) {
  let t = 1000;
  const clock = { now: () => t };
  const timer = new IntervalTimer(compileRoutine(routine), { now: clock.now, scheduler: null, ...opts });
  const events: string[] = [];
  timer.on('status', (s) => events.push(`status:${s.status}${s.pauseReason ? `:${s.pauseReason}` : ''}`));
  timer.on('step', (s) => events.push(`step:${s.step!.index}`));
  timer.on('complete', () => events.push('complete'));
  /** Advance the clock in small ticks, like a real scheduler would. */
  const advance = (ms: number, tick = 100) => {
    for (let done = 0; done < ms; ) {
      const d = Math.min(tick, ms - done);
      t += d;
      done += d;
      timer.update();
    }
  };
  const jump = (ms: number) => {
    t += ms;
  };
  return { timer, events, advance, jump };
}

describe('IntervalTimer', () => {
  it('walks through every step and completes once', () => {
    const { timer, events, advance } = setup();
    timer.start();
    expect(timer.snapshot().step?.interval.label).toBe('On');
    advance(3000);
    expect(timer.snapshot().step?.interval.label).toBe('Off');
    expect(timer.snapshot().step?.repetition).toBe(1);
    advance(2000);
    expect(timer.snapshot().step?.repetition).toBe(2);
    advance(9000);
    expect(timer.currentStatus).toBe('completed');
    expect(events.filter((e) => e.startsWith('step:'))).toEqual(['step:0', 'step:1', 'step:2', 'step:3', 'step:4']);
    expect(events.filter((e) => e === 'complete')).toHaveLength(1);
    expect(timer.snapshot().sessionProgress).toBe(1);
  });

  it('derives position from timestamps, so irregular ticks do not drift', () => {
    const { timer, advance } = setup();
    timer.start();
    advance(2337, 7);
    advance(1500, 333);
    const s = timer.snapshot();
    expect(s.sessionElapsedMs).toBe(3837);
    expect(s.step?.index).toBe(1);
    expect(s.intervalElapsedMs).toBe(837);
  });

  it('runs the preparation countdown before the first step', () => {
    const { timer, events, advance } = setup(small, { preparationSeconds: 3 });
    timer.start();
    let s = timer.snapshot();
    expect(s.preparing).toBe(true);
    expect(s.step).toBeNull();
    expect(s.nextStep?.index).toBe(0);
    expect(s.sessionElapsedMs).toBe(0);
    advance(2900);
    expect(timer.currentStatus).toBe('preparing');
    advance(100);
    s = timer.snapshot();
    expect(s.preparing).toBe(false);
    expect(timer.currentStatus).toBe('running');
    expect(events).toContain('step:0');
  });

  it('pauses and resumes without counting paused time', () => {
    const { timer, advance, jump } = setup();
    timer.start();
    advance(1000);
    timer.pause();
    jump(60_000);
    expect(timer.snapshot().sessionElapsedMs).toBe(1000);
    timer.resume();
    advance(500);
    expect(timer.snapshot().sessionElapsedMs).toBe(1500);
  });

  it('treats a long gap between updates as a suspension and never completes silently', () => {
    const { timer, events, advance, jump } = setup();
    timer.start();
    advance(2000);
    jump(10 * 60_000); // frozen far beyond the end of the routine
    timer.update();
    expect(timer.currentStatus).toBe('paused');
    expect(timer.snapshot().pauseReason).toBe('suspended');
    expect(timer.snapshot().sessionElapsedMs).toBe(2000);
    expect(events).not.toContain('complete');
  });

  it('skips to the next interval and tracks skipped time', () => {
    const { timer, events, advance } = setup();
    timer.start();
    advance(1000);
    timer.skip();
    const s = timer.snapshot();
    expect(s.step?.index).toBe(1);
    expect(s.intervalElapsedMs).toBe(0);
    expect(s.skippedMs).toBe(2000);
    expect(events).toContain('step:1');
  });

  it('skips the preparation countdown without counting it as skipped', () => {
    const { timer } = setup(small, { preparationSeconds: 5 });
    timer.start();
    timer.skip();
    expect(timer.snapshot().step?.index).toBe(0);
    expect(timer.snapshot().skippedMs).toBe(0);
  });

  it('skip keeps a paused session paused', () => {
    const { timer, jump } = setup();
    timer.start();
    timer.pause();
    timer.skip();
    jump(5000);
    expect(timer.currentStatus).toBe('paused');
    expect(timer.snapshot().step?.index).toBe(1);
    expect(timer.snapshot().intervalElapsedMs).toBe(0);
  });

  it('completes when the last interval is skipped', () => {
    const { timer, events } = setup();
    timer.start();
    for (let i = 0; i < 5; i++) timer.skip();
    expect(timer.currentStatus).toBe('completed');
    expect(events.filter((e) => e === 'complete')).toHaveLength(1);
  });

  it('stop ends the session without completion', () => {
    const { timer, events, advance } = setup();
    timer.start();
    advance(1000);
    timer.stop();
    advance(20_000);
    expect(timer.currentStatus).toBe('stopped');
    expect(events).not.toContain('complete');
  });

  it('restart goes back to the beginning, including preparation', () => {
    const { timer, advance } = setup(small, { preparationSeconds: 2 });
    timer.start();
    advance(6000);
    timer.skip();
    timer.restart();
    const s = timer.snapshot();
    expect(s.preparing).toBe(true);
    expect(s.sessionElapsedMs).toBe(0);
    expect(s.skippedMs).toBe(0);
  });

  it('emits whole seconds remaining once per second', () => {
    const { timer, advance } = setup();
    const seconds: number[] = [];
    timer.on('second', (s, n) => {
      if (s.step?.index === 0) seconds.push(n);
    });
    timer.start();
    advance(3000, 50);
    expect(seconds).toEqual([3, 2, 1]);
  });

  it('runs the default routine for exactly 300 seconds', () => {
    const { timer, events, advance } = setup(DEFAULT_ROUTINE);
    timer.start();
    advance(299_900, 250);
    expect(timer.currentStatus).toBe('running');
    advance(100);
    expect(timer.currentStatus).toBe('completed');
    expect(events.filter((e) => e.startsWith('step:'))).toHaveLength(16 + 20 + 24 + 1);
  });

  it('moves through phases and counts repetitions in the default routine', () => {
    const { timer, advance } = setup(DEFAULT_ROUTINE);
    timer.start();
    const at = () => {
      const s = timer.snapshot().step!;
      return `${s.phaseName} ${s.repetition}/${s.totalRepetitions} ${s.interval.label}`;
    };
    expect(at()).toBe('Stability 1/8 Hold');
    advance(75_000, 250);
    expect(at()).toBe('Stability 8/8 Rest');
    advance(5_000, 250);
    expect(at()).toBe('Activation 1/10 Pulse');
    advance(30_000, 250);
    expect(at()).toBe('Release 1/12 Inhale');
    advance(120_000, 250);
    expect(at()).toBe('Recovery 1/1 Relax');
  });
});

describe('IntervalTimer with the real scheduler (fake timers)', () => {
  afterEach(() => vi.useRealTimers());

  it('completes on its own after the routine duration, with preparation', () => {
    vi.useFakeTimers();
    const timer = new IntervalTimer(compileRoutine(small), { preparationSeconds: 2, now: () => Date.now() });
    let completed = 0;
    timer.on('complete', () => completed++);
    timer.start();
    vi.advanceTimersByTime(2000 + 13_900);
    expect(timer.currentStatus).toBe('running');
    vi.advanceTimersByTime(400);
    expect(timer.currentStatus).toBe('completed');
    expect(completed).toBe(1);
  });

  it('does not drift over a full default session', () => {
    vi.useFakeTimers();
    const timer = new IntervalTimer(compileRoutine(DEFAULT_ROUTINE), { now: () => Date.now() });
    let completedAt = 0;
    const start = Date.now();
    timer.on('complete', () => (completedAt = Date.now() - start));
    timer.start();
    vi.advanceTimersByTime(301_000);
    // Finishes within one scheduler tick of exactly 300 s.
    expect(completedAt).toBeGreaterThanOrEqual(300_000);
    expect(completedAt).toBeLessThan(300_260);
  });
});
