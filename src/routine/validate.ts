import { INTERVAL_TYPES, type Routine } from './types';

export const LIMITS = {
  maxDurationSeconds: 3600,
  maxRepetitions: 500,
  maxTotalSeconds: 4 * 3600,
  maxLabelLength: 60,
} as const;

export type ValidationResult = { ok: true; routine: Routine } | { ok: false; errors: string[] };

const BREATH = ['in', 'out', 'hold'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isText(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= LIMITS.maxLabelLength;
}

/**
 * Validate untrusted routine data (e.g. from storage or a future editor) before it reaches the engine.
 * Returns every problem found, not just the first.
 */
export function validateRoutine(input: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isRecord(input)) return { ok: false, errors: ['Routine must be an object.'] };
  if (!isText(input.id)) errors.push('Routine id is required.');
  if (!isText(input.name)) errors.push('Routine name is required.');
  if (input.description !== undefined && typeof input.description !== 'string') {
    errors.push('Routine description must be text.');
  }
  if (!Array.isArray(input.phases) || input.phases.length === 0) {
    errors.push('Routine needs at least one phase.');
    return { ok: false, errors };
  }

  const phaseIds = new Set<string>();
  let totalSeconds = 0;

  input.phases.forEach((phase: unknown, p) => {
    const where = `Phase ${p + 1}`;
    if (!isRecord(phase)) {
      errors.push(`${where} must be an object.`);
      return;
    }
    if (!isText(phase.id)) errors.push(`${where}: id is required.`);
    else if (phaseIds.has(phase.id)) errors.push(`${where}: duplicate id "${phase.id}".`);
    else phaseIds.add(phase.id);
    if (!isText(phase.name)) errors.push(`${where}: name is required.`);

    const reps = phase.repetitions;
    const repsOk =
      typeof reps === 'number' && Number.isInteger(reps) && reps >= 1 && reps <= LIMITS.maxRepetitions;
    if (!repsOk) errors.push(`${where}: repetitions must be a whole number from 1 to ${LIMITS.maxRepetitions}.`);

    if (!Array.isArray(phase.intervals) || phase.intervals.length === 0) {
      errors.push(`${where}: needs at least one interval.`);
      return;
    }

    const intervalIds = new Set<string>();
    let phaseSeconds = 0;
    phase.intervals.forEach((interval: unknown, i) => {
      const at = `${where}, interval ${i + 1}`;
      if (!isRecord(interval)) {
        errors.push(`${at} must be an object.`);
        return;
      }
      if (!isText(interval.id)) errors.push(`${at}: id is required.`);
      else if (intervalIds.has(interval.id)) errors.push(`${at}: duplicate id "${interval.id}".`);
      else intervalIds.add(interval.id);
      if (!isText(interval.label)) errors.push(`${at}: label is required.`);
      const d = interval.durationSeconds;
      if (typeof d !== 'number' || !Number.isFinite(d) || d <= 0 || d > LIMITS.maxDurationSeconds) {
        errors.push(`${at}: duration must be between 0 and ${LIMITS.maxDurationSeconds} seconds.`);
      } else {
        phaseSeconds += d;
      }
      if (!INTERVAL_TYPES.includes(interval.type as never)) {
        errors.push(`${at}: type must be one of ${INTERVAL_TYPES.join(', ')}.`);
      }
      if (interval.breath !== undefined && !BREATH.includes(interval.breath as string)) {
        errors.push(`${at}: breath must be one of ${BREATH.join(', ')}.`);
      }
    });
    if (repsOk) totalSeconds += phaseSeconds * (reps as number);
  });

  if (totalSeconds > LIMITS.maxTotalSeconds) {
    errors.push(`Routine is too long (max ${LIMITS.maxTotalSeconds / 3600} hours).`);
  }

  return errors.length ? { ok: false, errors } : { ok: true, routine: input as unknown as Routine };
}
