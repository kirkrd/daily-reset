import { addDays, isValidLocalDate, startOfWeek, toLocalDate, type LocalDate } from './dates';
import { readJson, writeJson } from './store';

export interface SessionRecord {
  id: string;
  routineId: string;
  routineName: string;
  /** ISO timestamp of completion. */
  completedAt: string;
  /** Local calendar day of completion, fixed at the time it happened. */
  date: LocalDate;
  durationSeconds: number;
  skippedSeconds: number;
}

export interface Stats {
  totalSessions: number;
  currentStreak: number;
  longestStreak: number;
  sessionsThisWeek: number;
  completedToday: boolean;
}

const KEY = 'history';
const MAX_RECORDS = 5000;

export function loadHistory(): SessionRecord[] {
  const raw = readJson<unknown>(KEY, []);
  if (!Array.isArray(raw)) return [];
  return sanitizeHistory(raw);
}

/** Drop malformed entries and sort oldest first. */
export function sanitizeHistory(raw: unknown[]): SessionRecord[] {
  return raw.filter(isSessionRecord).sort((a, b) => a.completedAt.localeCompare(b.completedAt));
}

export function appendSession(
  input: Omit<SessionRecord, 'id' | 'completedAt' | 'date'>,
  at: Date = new Date(),
): SessionRecord {
  const record: SessionRecord = {
    id: newId(),
    completedAt: at.toISOString(),
    date: toLocalDate(at),
    ...input,
  };
  const history = [...loadHistory(), record].slice(-MAX_RECORDS);
  writeJson(KEY, history);
  return record;
}

export function saveHistory(history: SessionRecord[]): boolean {
  return writeJson(KEY, history.slice(-MAX_RECORDS));
}

export function clearHistory(): void {
  writeJson(KEY, []);
}

/** Streaks count distinct calendar days, so several sessions on one day count once. */
export function computeStats(history: SessionRecord[], today: LocalDate = toLocalDate(new Date())): Stats {
  const days = new Set(history.map((r) => r.date));

  // A streak stays alive through today until midnight: if today isn't done yet, count from yesterday.
  let currentStreak = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }

  let longestStreak = 0;
  let run = 0;
  let prev: LocalDate | null = null;
  for (const day of [...days].sort()) {
    run = prev !== null && addDays(prev, 1) === day ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    prev = day;
  }

  const weekStart = startOfWeek(today);
  const sessionsThisWeek = history.filter((r) => r.date >= weekStart && r.date <= today).length;

  return {
    totalSessions: history.length,
    currentStreak,
    longestStreak,
    sessionsThisWeek,
    completedToday: days.has(today),
  };
}

// crypto.randomUUID needs a secure context; plain-http LAN testing on a phone doesn't have one.
function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isSessionRecord(v: unknown): v is SessionRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.routineId === 'string' &&
    typeof r.routineName === 'string' &&
    typeof r.completedAt === 'string' &&
    !Number.isNaN(Date.parse(r.completedAt)) &&
    isValidLocalDate(r.date) &&
    isNonNegative(r.durationSeconds) &&
    isNonNegative(r.skippedSeconds)
  );
}

function isNonNegative(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}
