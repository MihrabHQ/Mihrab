/**
 * Is an announcement due from one of the listed authorities?
 * (docs/ramadan-excused-plan.md §4.10)
 *
 * For Saudi Arabia, Morocco and Algeria — Indonesia has its own reminder,
 * `isbatReminder.ts` — and for 1 Ramadan and 1 Shawwal, this writes one
 * GitHub issue (title on the first line, then the body) per announcement
 * that may come this evening and is not in data/hijri/v1/announcements.json
 * yet. The workflow opens each title once, so an issue appears on the first
 * evening it may be needed and stays open until it is handled.
 *
 * Which evening is "its 29th": for Shawwal, when the file already has that
 * authority's Ramadan, exactly 28 days after it. Otherwise the authority
 * may sight a day either side of the arithmetic calendar, so the window
 * opens three days before the calendar's first of the month.
 *
 * Usage: npx tsx tools/hijri-calendars/announcementReminder.ts <outdir> [yyyy-mm-dd]
 * Writes <outdir>/<n>.md; writes nothing on a day nothing is due.
 */
import fs from 'fs';
import path from 'path';
import { parseAnnouncements, type Announcement } from '../../src/hijri/announcementsFile';
import { tabularGregorianToHijri, tabularMonthStartJd } from '../../src/hijri/convert';
import { julianDay } from '../../src/hijri/calendar';

const NAMES = { sa: 'Saudi Arabia', ma: 'Morocco', dz: 'Algeria' } as const;
const MONTHS = { 9: 'Ramadan', 10: 'Shawwal' } as const;
type A = keyof typeof NAMES;

const outdir = process.argv[2];
if (!outdir) {
  console.error('usage: announcementReminder.ts <outdir> [yyyy-mm-dd]');
  process.exit(1);
}
// The day in Mecca (UTC+3); Morocco and Algeria are on the same date by morning.
const today = process.argv[3] ?? new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
const [ty, tm, td] = today.split('-').map(Number);
const todayJd = julianDay(ty, tm, td);

const file = parseAnnouncements(
  JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/hijri/v1/announcements.json'), 'utf8')),
);
const list: readonly Announcement[] = file?.announcements ?? [];
const has = (a: A, year: number, month: number) =>
  list.find(e => e.authority === a && e.year === year && e.month === month);

const jdOf = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return julianDay(y, m, d);
};
const ymdOf = (jd: number) => {
  const ms = (jd - 2440588) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
};

/** The evenings an announcement of 1 `month`/`year` may come on, as JDNs. */
function evenings(a: A, year: number, month: 9 | 10): number[] {
  if (month === 10) {
    const r = has(a, year, 9);
    if (r) return [jdOf(r.start) + 28];
  }
  const s = tabularMonthStartJd(year, month);
  return [s - 3, s - 2, s - 1];
}

const h = tabularGregorianToHijri(new Date(ty, tm - 1, td, 12));
fs.mkdirSync(outdir, { recursive: true });
let n = 0;
for (const year of [h.year, h.year + 1]) {
  for (const month of [9, 10] as const) {
    for (const a of Object.keys(NAMES) as A[]) {
      if (has(a, year, month)) continue;
      const due = evenings(a, year, month);
      if (!due.includes(todayJd)) continue;
      const calendar = ymdOf(tabularMonthStartJd(year, month));
      const title = `Announcement due: 1 ${MONTHS[month]} ${year} H (${NAMES[a]})`;
      const body = [
        `${NAMES[a]} may announce **1 ${MONTHS[month]} ${year} H** this evening or one of the next (today is ${today}; the arithmetic calendar puts it on ${calendar}).`,
        '',
        `Phones that follow ${NAMES[a]} — everyone located there on Automatic, and anyone who chose it — skip the question once it is recorded.`,
        '',
        'When it is announced, from the repository root:',
        '',
        '```sh',
        `npx tsx tools/hijri-calendars/announce.ts ${a} ${year} ${month} <yyyy-mm-dd> --source "<who announced it>" --url "https://…"`,
        'npx jest __tests__/hijriAnnouncements.test.ts',
        '```',
        '',
        'Then commit and push to main, and close this issue. If nothing was announced tonight (the month is completed to 30), leave it open.',
      ].join('\n');
      n += 1;
      fs.writeFileSync(path.join(outdir, `${n}.md`), `${title}\n${body}\n`);
    }
  }
}
console.log(`${n} announcement(s) due on ${today}`);
