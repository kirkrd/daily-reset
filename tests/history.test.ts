import { describe, expect, it } from 'vitest';
import { addDays, startOfWeek } from '../src/storage/dates';
import { appendSession, computeStats, type SessionRecord } from '../src/storage/history';
import { sanitizeSettings } from '../src/storage/settings';

const rec = (date: string, n = 0): SessionRecord => ({
  id: `${date}-${n}`,
  routineId: 'r',
  routineName: 'R',
  completedAt: `${date}T08:00:00.000Z`,
  date,
  durationSeconds: 300,
  skippedSeconds: 0,
});

describe('computeStats', () => {
  it('is all zero with no history', () => {
    expect(computeStats([], '2026-12-05')).toEqual({
      totalSessions: 0,
      currentStreak: 0,
      longestStreak: 0,
      sessionsThisWeek: 0,
      completedToday: false,
    });
  });

  it('counts several sessions on one day as one streak day', () => {
    const s = computeStats([rec('2026-12-04'), rec('2026-12-05', 1), rec('2026-12-05', 2)], '2026-12-05');
    expect(s.currentStreak).toBe(2);
    expect(s.totalSessions).toBe(3);
    expect(s.completedToday).toBe(true);
  });

  it('keeps the streak alive until today ends', () => {
    const s = computeStats([rec('2026-12-03'), rec('2026-12-04')], '2026-12-05');
    expect(s.currentStreak).toBe(2);
    expect(s.completedToday).toBe(false);
  });

  it('breaks the streak after a missed day', () => {
    expect(computeStats([rec('2026-12-02'), rec('2026-12-03')], '2026-12-05').currentStreak).toBe(0);
  });

  it('finds the longest streak across month boundaries', () => {
    const days = ['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-10', '2026-12-05'];
    const s = computeStats(days.map((d) => rec(d)), '2026-12-05');
    expect(s.longestStreak).toBe(4);
    expect(s.currentStreak).toBe(1);
  });

  it('counts sessions this week from Monday', () => {
    // 2026-12-05 is a Saturday; the week starts Monday 2026-11-30.
    const s = computeStats([rec('2026-11-29'), rec('2026-11-30'), rec('2026-12-05'), rec('2026-12-05', 1)], '2026-12-05');
    expect(s.sessionsThisWeek).toBe(3);
  });
});

describe('local timezone', () => {
  it('records the local calendar day, not the UTC day', () => {
    // 23:30 UTC on 4 Dec is 00:30 on 5 Dec in Stockholm (tests run with TZ=Europe/Stockholm).
    const r = appendSession({ routineId: 'r', routineName: 'R', durationSeconds: 300, skippedSeconds: 0 }, new Date('2026-12-04T23:30:00Z'));
    expect(r.date).toBe('2026-12-05');
  });

  it('keeps a streak across a DST change', () => {
    const s = computeStats([rec('2026-10-24'), rec('2026-10-25'), rec('2026-10-26')], '2026-10-26');
    expect(s.currentStreak).toBe(3);
  });
});

describe('dates', () => {
  it('steps across DST changes by calendar day', () => {
    // Europe/Stockholm switches on 2026-03-29 and 2026-10-25; calendar arithmetic must not care.
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('uses Monday as the first day of the week', () => {
    expect(startOfWeek('2026-12-05')).toBe('2026-11-30');
    expect(startOfWeek('2026-11-30')).toBe('2026-11-30');
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30');
  });
});

describe('sanitizeSettings', () => {
  it('falls back to defaults for junk and clamps values', () => {
    expect(sanitizeSettings('nope').soundEnabled).toBe(true);
    const s = sanitizeSettings({ volume: 5, preparationSeconds: -3, wakeLock: 'yes' });
    expect(s.volume).toBe(1);
    expect(s.preparationSeconds).toBe(0);
    expect(s.wakeLock).toBe(true);
  });
});
