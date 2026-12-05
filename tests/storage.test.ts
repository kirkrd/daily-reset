import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTINE } from '../src/routine/defaultRoutine';
import { createBackup, parseBackup, restoreBackup, serializeBackup } from '../src/storage/backup';
import { appendSession, clearHistory, loadHistory } from '../src/storage/history';
import { loadActiveRoutine, loadRoutines, saveRoutines } from '../src/storage/routines';
import { ensureSchema } from '../src/storage/schema';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/storage/settings';

const KEY = (k: string) => `daily-reset:v1:${k}`;

describe('storage recovery', () => {
  it('falls back to defaults when stored JSON is corrupt', () => {
    localStorage.setItem(KEY('settings'), '{not json');
    localStorage.setItem(KEY('history'), '"a string"');
    localStorage.setItem(KEY('routines'), '{}');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(loadHistory()).toEqual([]);
    expect(loadRoutines()).toEqual([]);
  });

  it('drops malformed history entries and keeps valid ones', () => {
    appendSession({ routineId: 'r', routineName: 'R', durationSeconds: 300, skippedSeconds: 0 });
    const stored = JSON.parse(localStorage.getItem(KEY('history'))!);
    stored.push({ id: 'x' }, null, { ...stored[0], id: 'y', date: '2026-02-30' }, { ...stored[0], id: 'z', durationSeconds: -1 });
    localStorage.setItem(KEY('history'), JSON.stringify(stored));
    expect(loadHistory()).toHaveLength(1);
  });

  it('ignores invalid custom routines and falls back to the default', () => {
    saveRoutines([{ ...DEFAULT_ROUTINE, phases: [] }]);
    expect(loadActiveRoutine(DEFAULT_ROUTINE)).toBe(DEFAULT_ROUTINE);
  });

  it('records the schema version', () => {
    ensureSchema();
    expect(JSON.parse(localStorage.getItem(KEY('schema'))!)).toEqual({ version: 1 });
  });

  it('uses namespaced, versioned keys', () => {
    saveSettings(DEFAULT_SETTINGS);
    appendSession({ routineId: 'r', routineName: 'R', durationSeconds: 300, skippedSeconds: 0 });
    expect(localStorage.getItem(KEY('settings'))).not.toBeNull();
    expect(localStorage.getItem(KEY('history'))).not.toBeNull();
  });
});

describe('JSON export and import', () => {
  it('round-trips settings, routines and history', () => {
    saveSettings({ ...DEFAULT_SETTINGS, volume: 0.3, preparationSeconds: 10 });
    const custom = { ...structuredClone(DEFAULT_ROUTINE), name: 'Mine' };
    saveRoutines([custom]);
    appendSession({ routineId: 'r', routineName: 'Mine', durationSeconds: 300, skippedSeconds: 5 }, new Date(2026, 11, 1, 9));
    appendSession({ routineId: 'r', routineName: 'Mine', durationSeconds: 300, skippedSeconds: 0 }, new Date(2026, 11, 2, 9));

    const json = serializeBackup(createBackup(new Date(2026, 11, 5)));
    localStorage.clear();
    clearHistory();

    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.skippedSessions).toBe(0);
    expect(restoreBackup(parsed.backup)).toBe(true);

    expect(loadSettings().volume).toBe(0.3);
    expect(loadSettings().preparationSeconds).toBe(10);
    expect(loadRoutines()[0]?.name).toBe('Mine');
    expect(loadHistory().map((r) => r.date)).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('rejects files that are not backups', () => {
    expect(parseBackup('nope')).toMatchObject({ ok: false, error: 'The file is not valid JSON.' });
    expect(parseBackup('[]')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"other"}')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"daily-reset","schemaVersion":99,"history":[],"routines":[]}')).toMatchObject({
      ok: false,
      error: expect.stringContaining('newer version'),
    });
    expect(parseBackup('{"app":"daily-reset","schemaVersion":1}')).toMatchObject({ ok: false });
  });

  it('skips invalid entries and sanitises settings', () => {
    const result = parseBackup(
      JSON.stringify({
        app: 'daily-reset',
        schemaVersion: 1,
        exportedAt: '2026-12-05T10:00:00.000Z',
        settings: { volume: 9, soundEnabled: 'loud' },
        routines: [{ id: 'bad' }, DEFAULT_ROUTINE],
        history: [{ junk: true }],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skippedSessions).toBe(1);
    expect(result.skippedRoutines).toBe(1);
    expect(result.backup.routines).toHaveLength(1);
    expect(result.backup.settings.volume).toBe(1);
    expect(result.backup.settings.soundEnabled).toBe(true);
  });
});
