/**
 * The one file a mosque's own timetable is loaded from, written and read.
 *
 * ONE FORMAT, NOT ANY. Every mosque's file would name and order its columns
 * its own way, and a column guessed wrong is an adhan at the wrong time. So
 * the app writes the file, filled in with its own times for the place, and
 * reads back that file alone: its headings, one day to a row, no day left out.
 *
 * What it forgives is what a spreadsheet does to a file on its way through:
 * the separator of the country, `6:05`, `06:05:00`, `6:05 AM`, `6.05`,
 * Persian and Arabic digits, empty rows at the foot. The date is three
 * columns of whole numbers because a spreadsheet rewrites a date in its own
 * country's order, and 3/4 is then two different days.
 */
import { OWN_KEYS, OWN_MAX_DAYS, dayNumber, dayOfKey, keyOfDay, type OwnKey } from '../settings/ownTimetable';

export const COLUMNS = ['year', 'month', 'day', 'fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

export type OwnDays = { from: string; days: string };
export type OwnCell = { row: number; key?: OwnKey; date?: string };
/** What is wrong with a file; `rows` are its own row numbers, the heading being 1. */
export type CsvProblem =
  | { code: 'spreadsheet' | 'empty' | 'headings' | 'tooLong' }
  | { code: 'date' | 'time' | 'order' | 'gap'; rows: OwnCell[] };
/** `disorder`: days whose times do not follow each other, for the caller to judge (`load.ts`). */
export type CsvResult = { ok: true; value: OwnDays; disorder: OwnCell[] } | { ok: false; problem: CsvProblem };

/** Rows said by number; past these the file is wrong as a whole. */
export const MOST_ROWS = 5;

/** `;` where the country writes 1,1: a spreadsheet there puts a comma's columns all in one. */
export function separatorHere(): ';' | ',' {
  try {
    return (1.1).toLocaleString().includes(',') ? ';' : ',';
  } catch {
    return ',';
  }
}

export function writeTemplate(days: ReadonlyArray<{ key: string; times: Readonly<Record<OwnKey, string>> }>, sep: string = separatorHere()): string {
  const rows = days.map(d => [...d.key.split('-').map(Number), ...OWN_KEYS.map(k => d.times[k])].join(sep));
  return [COLUMNS.join(sep), ...rows].join('\r\n') + '\r\n';
}

/** ۰–۹ and ٠–٩ as 0–9. */
const latinDigits = (s: string): string =>
  s.replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 0x06f0)).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x0660));

/** Minutes from midnight, or null for what is not a time. */
export function minutesOf(cell: string): number | null {
  const m = /^(\d{1,2})[:.](\d{2})(?:[:.]00)?(?:\s*([ap])\.?m\.?)?$/i.exec(cell);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  }
  return h > 23 ? null : h * 60 + min;
}

const two = (n: number): string => String(n).padStart(2, '0');
const cellsOf = (line: string, sep: string): string[] => line.split(sep).map(c => c.trim().replace(/^"(.*)"$/, '$1').trim());

/** Isha — and in a northern summer Maghrib — before this is after midnight, the evening of its own day. */
const SMALL_HOURS = 6 * 60;

export function readTimetable(text: string): CsvResult {
  const bad = (problem: CsvProblem): CsvResult => ({ ok: false, problem });
  // An .xlsx (a zip) or an old .xls, sent as it was opened and not saved as CSV.
  if (/^(PK|\u00D0\u00CF|\uFFFD\uFFFD)/.test(text)) return bad({ code: 'spreadsheet' });
  const lines = latinDigits(text.replace(/^\uFEFF/, '')).split(/\r\n|\n|\r/);
  const head = lines.findIndex(l => l.replace(/[;,\t\s"]/g, '') !== '');
  if (head < 0) return bad({ code: 'empty' });
  const heading = lines[head] ?? '';
  const sep = [';', '\t', ','].find(s => heading.includes(s)) ?? ',';
  const names = cellsOf(heading, sep).map(c => c.toLowerCase());
  while (names.length > COLUMNS.length && names[names.length - 1] === '') names.pop();
  if (names.length !== COLUMNS.length || COLUMNS.some((c, i) => names[i] !== c)) return bad({ code: 'headings' });

  const dates: OwnCell[] = [];
  const times: OwnCell[] = [];
  const order: OwnCell[] = [];
  const gaps: OwnCell[] = [];
  let first = 0;
  let last = 0;
  let out = '';
  let count = 0;
  for (let i = head + 1; i < lines.length; i++) {
    const cells = cellsOf(lines[i] ?? '', sep);
    if (cells.every(c => c === '')) continue;
    const row = i + 1;
    const [y = NaN, m = NaN, d = NaN] = cells.slice(0, 3).map(c => (/^\d{1,4}$/.test(c) ? Number(c) : NaN));
    const n = dayNumber(y, m, d);
    // The 31st of a month without one is another day by the arithmetic.
    if (!(y >= 2000 && y <= 2199) || keyOfDay(n) !== `${y}-${two(m)}-${two(d)}`) {
      dates.push({ row });
      continue;
    }
    if (count === 0) first = n;
    else if (n !== last + 1) gaps.push({ row });
    last = n;
    count += 1;
    if (count > OWN_MAX_DAYS) return bad({ code: 'tooLong' });
    const day: number[] = [];
    OWN_KEYS.forEach((key, k) => {
      const v = minutesOf(cells[3 + k] ?? '');
      if (v === null) times.push({ row, key });
      else day.push(v);
    });
    if (day.length !== OWN_KEYS.length) continue;
    const late = day.map((v, k) => (k >= 4 && v < SMALL_HOURS ? v + 1440 : v));
    const wrong = late.findIndex((v, k) => k > 0 && v <= (late[k - 1] ?? -1));
    if (wrong > 0) order.push({ row, key: OWN_KEYS[wrong], date: keyOfDay(n) });
    out += day.map(v => two(Math.floor(v / 60)) + two(v % 60)).join('');
  }
  for (const [code, rows] of [['date', dates], ['time', times], ['gap', gaps]] as const) {
    if (rows.length > 0) return bad({ code, rows: rows.slice(0, MOST_ROWS) });
  }
  if (count === 0) return bad({ code: 'empty' });
  return { ok: true, value: { from: keyOfDay(first), days: out }, disorder: order };
}

/**
 * The table of a place with a file put into it: the file's days stand for its
 * own, and the days before and after them are kept — next month's, next
 * year's, or one month corrected. A file that covers all of it, or that leaves
 * a gap between them, takes its place.
 */
export function joinedTo(old: OwnDays | null, next: OwnDays): OwnDays {
  if (!old || !old.days) return next;
  const DAY = 24;
  const [a, b] = [dayOfKey(old.from), dayOfKey(next.from)];
  const [aEnd, bEnd] = [a + old.days.length / DAY, b + next.days.length / DAY];
  if (b > aEnd || a > bEnd || (b <= a && bEnd >= aEnd)) return next;
  const days = old.days.slice(0, Math.max(0, b - a) * DAY) + next.days + old.days.slice(Math.max(0, bEnd - a) * DAY);
  const over = Math.max(0, days.length / DAY - OWN_MAX_DAYS);
  return { from: keyOfDay(Math.min(a, b) + over), days: days.slice(over * DAY) };
}
