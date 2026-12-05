/** Local-calendar date helpers. Dates are 'YYYY-MM-DD' strings in the user's local timezone. */

export type LocalDate = string;

export function toLocalDate(d: Date): LocalDate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local midnight of a LocalDate. Uses the Date constructor so DST shifts are handled. */
export function fromLocalDate(s: LocalDate): Date {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

export function addDays(s: LocalDate, days: number): LocalDate {
  const d = fromLocalDate(s);
  d.setDate(d.getDate() + days);
  return toLocalDate(d);
}

/** Monday of the week containing `s` (ISO week, as used in Sweden and most of Europe). */
export function startOfWeek(s: LocalDate): LocalDate {
  const d = fromLocalDate(s);
  const offset = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(s, -offset);
}

export function isValidLocalDate(s: unknown): s is LocalDate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toLocalDate(fromLocalDate(s)) === s;
}
