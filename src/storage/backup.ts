import type { Routine } from '../routine/types';
import { validateRoutine } from '../routine/validate';
import { loadHistory, sanitizeHistory, saveHistory, type SessionRecord } from './history';
import { loadRoutines, saveRoutines } from './routines';
import { SCHEMA_VERSION } from './schema';
import { loadSettings, sanitizeSettings, saveSettings, type Settings } from './settings';

export const BACKUP_APP_ID = 'daily-reset';

export interface Backup {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  settings: Settings;
  routines: Routine[];
  history: SessionRecord[];
}

export type ParseResult =
  | { ok: true; backup: Backup; skippedSessions: number; skippedRoutines: number }
  | { ok: false; error: string };

export function createBackup(now: Date = new Date()): Backup {
  return {
    app: BACKUP_APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    settings: loadSettings(),
    routines: loadRoutines(),
    history: loadHistory(),
  };
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

/** Parse and validate an imported file. Malformed sessions and routines are dropped and counted. */
export function parseBackup(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, error: 'The file is not a Daily Reset backup.' };
  }
  const d = data as Record<string, unknown>;
  if (d.app !== BACKUP_APP_ID) return { ok: false, error: 'The file is not a Daily Reset backup.' };
  if (typeof d.schemaVersion !== 'number' || d.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, error: 'The backup was made by a newer version of the app. Update the app and try again.' };
  }
  if (!Array.isArray(d.history) || !Array.isArray(d.routines)) {
    return { ok: false, error: 'The backup is missing its session history or routines.' };
  }

  const history = sanitizeHistory(d.history);
  const routines = d.routines.flatMap((r) => {
    const result = validateRoutine(r);
    return result.ok ? [result.routine] : [];
  });

  return {
    ok: true,
    backup: {
      app: BACKUP_APP_ID,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: typeof d.exportedAt === 'string' ? d.exportedAt : '',
      settings: sanitizeSettings(d.settings),
      routines,
      history,
    },
    skippedSessions: d.history.length - history.length,
    skippedRoutines: d.routines.length - routines.length,
  };
}

/** Replace all local data with the backup. */
export function restoreBackup(backup: Backup): boolean {
  saveSettings(backup.settings);
  return saveRoutines(backup.routines) && saveHistory(backup.history);
}

export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `daily-reset-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}
