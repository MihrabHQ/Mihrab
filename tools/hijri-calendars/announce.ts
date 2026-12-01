/**
 * Record an announcement of 1 Ramadan or 1 Shawwal
 * (docs/ramadan-excused-plan.md §4.10).
 *
 * Writes the entry into the file phones read — data/hijri/v1/announcements.json
 * for Saudi Arabia, Morocco and Algeria; overrides.json's `mabims` list for
 * Indonesia, whose sidang isbat results already live there — and refuses
 * anything the app would drop: an unknown authority, a month other than
 * Ramadan or Shawwal, a day that does not exist, no source, a link that is
 * not https, or a date more than two days from the arithmetic calendar.
 * An entry for the same authority and month is replaced (a correction).
 *
 * Usage:
 *   npx tsx tools/hijri-calendars/announce.ts <sa|ma|dz|id> <hijri-year> <9|10> <yyyy-mm-dd> \
 *     --source "<who announced it>" --url "https://…"
 *
 * Then commit and push to main; phones that follow the authority stop
 * asking within one poll (15 minutes on the evening, while Today is open).
 */
import fs from 'fs';
import path from 'path';
import { parseAnnouncements } from '../../src/hijri/announcementsFile';
import { parseOverrides, isRealDay } from '../../src/hijri/overridesFile';
import { isAuthorityId } from '../../src/hijri/authorities';
import { tabularMonthStartJd } from '../../src/hijri/convert';
import { julianDay, MAX_OVERRIDE_SHIFT_DAYS } from '../../src/hijri/calendar';

const ROOT = path.join(__dirname, '../../data/hijri/v1');
const ANNOUNCEMENTS = path.join(ROOT, 'announcements.json');
const OVERRIDES = path.join(ROOT, 'overrides.json');

function fail(msg: string): never {
  console.error(`announce: ${msg}`);
  process.exit(1);
}

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

const [authority, yearArg, monthArg, start] = process.argv.slice(2);
const year = Number(yearArg);
const month = Number(monthArg);
const source = flag('source')?.trim();
const url = flag('url')?.trim();

if (!isAuthorityId(authority)) fail(`unknown authority "${authority}" (sa, ma, dz, id)`);
if (!Number.isInteger(year) || year < 1400 || year > 1600) fail(`bad Hijri year "${yearArg}"`);
if (month !== 9 && month !== 10) fail('month must be 9 (Ramadan) or 10 (Shawwal)');
if (!start || !isRealDay(start)) fail(`bad date "${start}" (yyyy-mm-dd)`);
if (!source) fail('--source is required: who announced it');
if (!url || !/^https:\/\/\S+$/.test(url)) fail('--url is required and must be https');

const [gy, gm, gd] = start.split('-').map(Number);
const off = julianDay(gy, gm, gd) - tabularMonthStartJd(year, month);
if (Math.abs(off) > MAX_OVERRIDE_SHIFT_DAYS) {
  fail(`${start} is ${off} days from the arithmetic calendar's 1/${month}/${year}; the app refuses more than ${MAX_OVERRIDE_SHIFT_DAYS}. Wrong year or month?`);
}

const byMonth = (a: { year: number; month: number }, b: { year: number; month: number }) =>
  a.year - b.year || a.month - b.month;

if (authority === 'id') {
  const raw = JSON.parse(fs.readFileSync(OVERRIDES, 'utf8'));
  const list = (raw.mabims as { year: number; month: number }[]).filter(
    e => !(e.year === year && e.month === month),
  );
  list.push({ year, month, start, source, url } as never);
  list.sort(byMonth);
  raw.mabims = list;
  // Strictly newer than any copy a phone holds: a time, not a bare date.
  raw.updated = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  if (!parseOverrides(raw)) fail('overrides.json would not validate; nothing written');
  fs.writeFileSync(OVERRIDES, `${JSON.stringify(raw, null, 2)}\n`);
  console.log(`overrides.json: mabims ${year}/${month} = ${start}, updated ${raw.updated}`);
} else {
  const raw = JSON.parse(fs.readFileSync(ANNOUNCEMENTS, 'utf8'));
  const list = (raw.announcements as { authority: string; year: number; month: number }[]).filter(
    e => !(e.authority === authority && e.year === year && e.month === month),
  );
  list.push({ authority, year, month, start, source, url });
  list.sort((a, b) => a.authority.localeCompare(b.authority) || byMonth(a, b));
  raw.announcements = list;
  const parsed = parseAnnouncements(raw);
  if (!parsed || parsed.announcements.length !== list.length) {
    fail('announcements.json would not read whole; nothing written');
  }
  fs.writeFileSync(ANNOUNCEMENTS, `${JSON.stringify(raw, null, 2)}\n`);
  console.log(`announcements.json: ${authority} ${year}/${month} = ${start}`);
}
console.log('Now: npx jest __tests__/hijriAnnouncements.test.ts, commit, push to main.');
