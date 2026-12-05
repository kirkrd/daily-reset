import { describe, expect, it } from 'vitest';
import { compileRoutine, routineDurationSeconds } from '../src/routine/compile';
import { DEFAULT_ROUTINE } from '../src/routine/defaultRoutine';
import { validateRoutine } from '../src/routine/validate';

describe('compileRoutine', () => {
  it('expands the default routine into 61 steps totalling 300 s', () => {
    const c = compileRoutine(DEFAULT_ROUTINE);
    expect(c.steps).toHaveLength(61);
    expect(c.totalMs).toBe(300_000);
    expect(routineDurationSeconds(DEFAULT_ROUTINE)).toBe(300);
  });

  it('keeps phase and repetition metadata on each step', () => {
    const c = compileRoutine(DEFAULT_ROUTINE);
    const firstRelease = c.steps.find((s) => s.phaseId === 'release')!;
    expect(firstRelease).toMatchObject({ phaseIndex: 2, repetition: 1, totalRepetitions: 12, startMs: 110_000 });
    const last = c.steps.at(-1)!;
    expect(last).toMatchObject({ phaseName: 'Recovery', startMs: 230_000, endMs: 300_000 });
  });

  it('lays steps end to end', () => {
    const { steps } = compileRoutine(DEFAULT_ROUTINE);
    steps.slice(1).forEach((s, i) => expect(s.startMs).toBe(steps[i]!.endMs));
  });
});

describe('validateRoutine', () => {
  it('accepts the default routine', () => {
    expect(validateRoutine(DEFAULT_ROUTINE).ok).toBe(true);
  });

  it('reports every problem', () => {
    const result = validateRoutine({
      id: 'x',
      name: '',
      phases: [
        { id: 'p', name: 'P', repetitions: 0, intervals: [{ id: 'i', label: 'I', durationSeconds: -1, type: 'nope' }] },
        { id: 'p', name: 'Q', repetitions: 1, intervals: [] },
      ],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      'Routine name is required.',
      'Phase 1: repetitions must be a whole number from 1 to 500.',
      'Phase 1, interval 1: duration must be between 0 and 3600 seconds.',
      'Phase 1, interval 1: type must be one of active, rest, breathing, recovery.',
      'Phase 2: duplicate id "p".',
      'Phase 2: needs at least one interval.',
    ]);
  });

  it('rejects non-objects and empty routines', () => {
    expect(validateRoutine(null).ok).toBe(false);
    expect(validateRoutine({ id: 'a', name: 'A', phases: [] }).ok).toBe(false);
  });

  it('rejects routines that are too long', () => {
    const r = structuredClone(DEFAULT_ROUTINE);
    r.phases[0]!.repetitions = 500;
    r.phases[0]!.intervals[0]!.durationSeconds = 3600;
    const result = validateRoutine(r);
    expect(result.ok).toBe(false);
  });
});
