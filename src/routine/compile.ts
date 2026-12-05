import type { CompiledRoutine, CompiledStep, Routine } from './types';

/** Expand phases × repetitions × intervals into a flat, timed sequence. */
export function compileRoutine(routine: Routine): CompiledRoutine {
  const steps: CompiledStep[] = [];
  let cursor = 0;

  routine.phases.forEach((phase, phaseIndex) => {
    for (let rep = 1; rep <= phase.repetitions; rep++) {
      for (const interval of phase.intervals) {
        const durationMs = Math.round(interval.durationSeconds * 1000);
        steps.push({
          index: steps.length,
          phaseId: phase.id,
          phaseName: phase.name,
          phaseIndex,
          repetition: rep,
          totalRepetitions: phase.repetitions,
          interval,
          durationMs,
          startMs: cursor,
          endMs: cursor + durationMs,
        });
        cursor += durationMs;
      }
    }
  });

  return { routine, steps, totalMs: cursor };
}

export function routineDurationSeconds(routine: Routine): number {
  return routine.phases.reduce(
    (sum, phase) =>
      sum + phase.repetitions * phase.intervals.reduce((s, i) => s + i.durationSeconds, 0),
    0,
  );
}
