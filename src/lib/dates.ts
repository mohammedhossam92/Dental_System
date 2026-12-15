/**
 * Date helpers. The clinic works in local calendar days, but the database stores
 * timestamps. Converting with `toISOString().split('T')[0]` silently shifts a day
 * for anyone east of UTC (Egypt is UTC+2), so every conversion goes through here.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD for the given moment in the user's local time zone. */
export function toLocalISODate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The current month as YYYY-MM in local time. */
export function toLocalISOMonth(d: Date = new Date()): string {
  return toLocalISODate(d).slice(0, 7);
}

/** Timestamp for 00:00 local time on a YYYY-MM-DD day. */
export function startOfLocalDayISO(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

/** Timestamp for the last millisecond of a YYYY-MM-DD day in local time. */
export function endOfLocalDayISO(day: string): string {
  return new Date(`${day}T23:59:59.999`).toISOString();
}

const LEGACY_MIDNIGHT_UTC = /^(\d{4}-\d{2}-\d{2})T00:00:00(\.0+)?(Z|\+00(:?00)?)$/;

/**
 * Turns a stored value back into the YYYY-MM-DD the user picked.
 * Older rows were saved as midnight UTC, newer ones as local start/end of day;
 * both come back as the intended calendar day.
 */
export function storedToLocalDate(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const legacy = value.match(LEGACY_MIDNIGHT_UTC);
  if (legacy) return legacy[1];
  const d = new Date(value);
  return isNaN(d.getTime()) ? value.slice(0, 10) : toLocalISODate(d);
}

/** First and last day (YYYY-MM-DD) of a month given as YYYY-MM. */
export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return { start: '', end: '' };
  const last = new Date(y, m, 0).getDate();
  return { start: `${month}-01`, end: `${month}-${pad(last)}` };
}

/** Human date in the active language, or a dash. */
export function formatDay(value: string | null | undefined, language: string): string {
  const day = storedToLocalDate(value);
  if (!day) return '—';
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Whole days from today (local) until the stored date; negative when past. */
export function daysUntil(value: string | null | undefined): number | null {
  const day = storedToLocalDate(value);
  if (!day) return null;
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

/**
 * Converts an Excel cell into YYYY-MM-DD. Spreadsheet dates arrive as serial
 * numbers (e.g. 46022) or as text; anything unrecognisable becomes null rather
 * than being sent to the database and failing the whole import.
 */
export function excelCellToISODate(cell: unknown): string | null {
  if (cell === null || cell === undefined || cell === '') return null;
  if (typeof cell === 'number' && isFinite(cell)) {
    // Excel's day 0 is 1899-12-30 (it counts the non-existent 1900-02-29).
    const ms = Math.round((cell - 25569) * 86_400_000);
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  if (cell instanceof Date) return isNaN(cell.getTime()) ? null : toLocalISODate(cell);
  const text = String(cell).trim();
  let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return null;
}
