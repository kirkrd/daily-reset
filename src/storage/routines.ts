import type { Routine } from '../routine/types';
import { validateRoutine } from '../routine/validate';
import { readJson, removeKey, writeJson } from './store';

/**
 * Custom routines. Stored as a list so more than one can be supported later;
 * the app currently uses the first valid entry and falls back to the default.
 */
const KEY = 'routines';

export function loadRoutines(): Routine[] {
  const raw = readJson<unknown>(KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const result = validateRoutine(r);
    return result.ok ? [result.routine] : [];
  });
}

export function loadActiveRoutine(fallback: Routine): Routine {
  return loadRoutines()[0] ?? fallback;
}

export function saveRoutines(routines: Routine[]): boolean {
  return writeJson(KEY, routines);
}

export function clearRoutines(): void {
  removeKey(KEY);
}
