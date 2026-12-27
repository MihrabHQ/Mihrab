/**
 * The cases every widget-contract reader is held to — TypeScript, Swift and
 * Kotlin alike (docs/rewrite-plan.md, step 1.3).
 *
 * `buildFixtures()` runs each case through the app's own reference code (the
 * generated TS readers and src/widget/wallClock.ts) and records the answers
 * in contract-tests/fixtures.json. The Swift and Kotlin harnesses read that
 * file and must give the same answers. So a change one platform reads
 * differently from the others fails a test, rather than a widget.
 *
 * The inputs are raw JSON text on purpose: some cases are about how a
 * number is WRITTEN (Swift's encoder writes an epoch as 1759000000000.0),
 * which a value built in JS and stringified could never show.
 */
import { execFileSync } from 'child_process';
import * as Contract from '../src/widget/contract.generated';
import {
  contractDateKey,
  formatContractMinutes,
  minutesFromHHmm,
} from '../src/widget/wallClock';
import type {
  WidgetContractDay,
  WidgetContractLiveActivity,
  WidgetContractPayload,
} from '../src/widget/contract.generated';
import {
  liveActivityAndroidPayload,
  liveActivityIosContent,
  type EpochOf,
} from '../src/liveActivity/liveActivityV2';
import {
  logPaused,
  sinceAdhanEnd,
  widgetPayloadV1FromV2,
  type WidgetNow,
} from '../src/widget/widgetPayloadV2';
import { widgetScenarios } from './scenarios';

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

// ── Decode cases ────────────────────────────────────────────────────────

const ROW = (key: string, minutes: number | null, name = key) => ({
  key,
  name,
  abbr: key.slice(0, 3),
  ...(minutes == null ? {} : { minutes }),
});

const DAY_1 = {
  dateKey: '2026-09-28',
  utcOffsetMinutes: 120,
  label: 'Mon, Sep 28',
  prayers: [
    ROW('Fajr', 312),
    ROW('Dhuhr', 752),
    ROW('Asr', 950),
    ROW('Maghrib', 1115),
    ROW('Isha', 1215),
  ],
  sunrise: ROW('Sunrise', 425),
  extras: [ROW('Lastthird', 150, 'الثلث الأخير')],
  estimated: false,
};

const FULL_PAYLOAD = {
  schemaVersion: 2,
  language: 'ar',
  clock: { hour12: true, am: 'ص', pm: 'م', periodFirst: false, isolate: false, shiftMinutes: 0 },
  locationName: 'Malmö',
  days: [
    DAY_1,
    { ...DAY_1, dateKey: '2026-09-29', label: 'Tue, Sep 29', extras: [] },
  ],
  seasonal: { jumuah: false, ramadan: false, eid: 'adha' },
  today: {
    dateKey: '2026-09-28',
    logged: 2,
    loggable: 3,
    owed: 1,
    prayers: [
      {
        key: 'Fajr',
        name: 'الفجر',
        minutes: 312,
        status: 'on-time',
        due: true,
      },
      { key: 'Dhuhr', name: 'الظهر', minutes: 752, status: 'qadha', due: true },
      { key: 'Asr', name: 'العصر', minutes: 950, due: false },
    ],
    pauses: [
      {
        from: { date: '2026-09-28', prayer: 'Maghrib' },
        to: { date: '2026-09-30', prayer: 'Dhuhr' },
      },
      { from: { date: '2026-10-02', prayer: 'Fajr' } },
    ],
  },
  practice: {
    streak: 12,
    bestStreak: 40,
    loggedToday: 2,
    owed: 3,
    sunnahRate: 0.25,
    fastsThisMonth: 1,
    days: [
      { d: '2026-09-27', kw: 470, l: 5, m: false, f: false, s: 4, p: 'oooll' },
      { d: '2026-09-28', kw: 200, l: 2, m: true, f: true, s: 0, p: 'om---' },
    ],
    since: '2025-01-03',
  },
  reading: {
    surah: 18,
    surahName: 'الكهف',
    ayah: 10,
    page: 294,
    juz: 15,
    pagesRead: 293,
    totalPages: 604,
    bookmarks: 4,
    lastReadAt: 1758990000000,
    mode: 'mushaf',
    khatmah: {
      day: 12,
      targetDays: 30,
      pagesToday: 20,
      doneToday: 5,
      behindBy: 0,
      daysLeft: 18,
      skipped: 2,
    },
    started: true,
    downloaded: true,
  },
  hijri: {
    dateKey: '',
    day: 6,
    month: 4,
    year: 1448,
    monthName: 'ربيع الآخر',
    label: '6 ربيع الآخر 1448',
    nextMonthName: 'جمادى الأولى',
    nextMonthInDays: 24,
  },
  hijriDays: [
    {
      dateKey: '2026-09-29',
      day: 7,
      month: 4,
      year: 1448,
      monthName: 'ربيع الآخر',
      label: '7 ربيع الآخر 1448',
      nextMonthName: 'جمادى الأولى',
      nextMonthInDays: 23,
    },
  ],
  hijriFromMaghrib: true,
  tasbih: {
    presetId: 'subhanallah',
    label: 'Subḥān Allāh',
    arabic: 'سُبْحَانَ ٱللَّٰهِ',
    count: 12,
    target: 33,
    unbounded: false,
    index: 0,
    total: 3,
    counts: [12, 0, 33],
    labels: ['Subḥān Allāh', 'Al-ḥamdu lillāh', 'Allāhu akbar'],
    targets: [33, 33, 34],
    unboundedFlags: [false, false, false],
    todayTotal: 45,
    todayRounds: 1,
  },
  sinceAdhanMinutes: 20,
};

type DecodeCase = { name: string; type: string; input: string };

const J = (v: unknown) => JSON.stringify(v);

export const DECODE_CASES: DecodeCase[] = [
  {
    name: 'a full payload reads back whole',
    type: 'Payload',
    input: J(FULL_PAYLOAD),
  },
  {
    name: 'the smallest payload: defaults filled in',
    type: 'Payload',
    input: '{"schemaVersion":2,"days":[]}',
  },
  {
    name: 'mistyped optional scalars fall back, not the payload',
    type: 'Payload',
    input: J({
      ...FULL_PAYLOAD,
      language: 5,
      clock: '12h',
      locationName: null,
    }),
  },
  {
    name: 'no schemaVersion: unreadable',
    type: 'Payload',
    input: J({ days: [] }),
  },
  {
    name: 'days not a list: unreadable',
    type: 'Payload',
    input: J({ schemaVersion: 2, days: { dateKey: '2026-09-28' } }),
  },
  {
    name: 'a broken day or row costs only itself',
    type: 'Payload',
    input: J({
      schemaVersion: 2,
      days: [
        { label: 'no dateKey', prayers: [] },
        { dateKey: '2026-09-27', prayers: null },
        {
          dateKey: '2026-09-28',
          prayers: [
            { key: 'Fajr', minutes: 312 },
            { name: 'no key', minutes: 400 },
            { key: 'Dhuhr', minutes: '12:32' },
            { key: 'Asr', minutes: 950.5 },
            { key: 'Maghrib', minutes: 3000000000 },
            'Isha',
            null,
          ],
          sunrise: 'at dawn',
          extras: null,
        },
      ],
    }),
  },
  {
    name: 'whole numbers written with a fraction of zero still read',
    type: 'Payload',
    input:
      '{"schemaVersion":2.0,"days":[{"dateKey":"2026-09-28","utcOffsetMinutes":120.0,"prayers":[{"key":"Fajr","minutes":312.0}]}]}',
  },
  {
    name: 'unknown enum values fall back; unknown keys are ignored',
    type: 'Payload',
    input: J({
      schemaVersion: 2,
      days: [],
      future: { anything: [1, 2, 3] },
      seasonal: { eid: 'christmas', jumuah: 'yes', ramadan: 1 },
      today: {
        dateKey: '2026-09-28',
        prayers: [{ key: 'Fajr', status: 'prayed', due: 'true' }],
      },
      reading: { mode: 'audio', surah: '18', lastReadAt: 'never' },
    }),
  },
  {
    name: 'a block missing a required field is absent, the rest stands',
    type: 'Payload',
    input: J({
      schemaVersion: 2,
      days: [],
      hijri: { day: 6, month: 4 },
      today: { logged: 3 },
      practice: {
        days: [{ kw: 100 }, { d: '2026-09-28', kw: 90.5, m: 'yes' }],
      },
    }),
  },
  {
    name: 'lists of scalars drop what they cannot read',
    type: 'Tasbih',
    input: J({
      counts: [1, 2.0, 'x', null, 4, 2.5, 3000000000],
      labels: ['a', null, 3, 'c'],
      targets: 'many',
      unboundedFlags: [true, 0, false],
    }),
  },
  {
    name: 'a practice rate may be any number, never text',
    type: 'Practice',
    input: J({ sunnahRate: 1, days: [] }),
  },
  {
    name: 'a practice rate as text is absent',
    type: 'Practice',
    input: J({ sunnahRate: '0.5' }),
  },
  { name: 'top level a list: unreadable', type: 'Payload', input: '[]' },
  { name: 'top level a number: unreadable', type: 'Payload', input: '5' },
  { name: 'top level null: unreadable', type: 'Payload', input: 'null' },
  {
    name: 'not JSON at all: unreadable',
    type: 'Payload',
    input: '{"schemaVersion":',
  },
  {
    name: 'a log tap as the app writes it',
    type: 'LogQueueEntry',
    input: J({ d: '2026-09-28', p: 'Fajr', t: 1759000000000 }),
  },
  {
    name: 'a log tap as Swift writes it (the epoch a Double)',
    type: 'LogQueueEntry',
    input: '{"d":"2026-09-28","p":"Asr","t":1759000000000.0}',
  },
  {
    name: 'a log tap an older widget queued (the epoch with a fraction)',
    type: 'LogQueueEntry',
    input: '{"d":"2026-09-28","p":"Asr","t":1759123456789.4321}',
  },
  {
    name: 'a log tap with a time as text: unreadable',
    type: 'LogQueueEntry',
    input: J({ d: '2026-09-28', p: 'Fajr', t: '1759000000000' }),
  },
  {
    name: 'a log tap with no time: unreadable',
    type: 'LogQueueEntry',
    input: J({ d: '2026-09-28', p: 'Fajr' }),
  },
  {
    name: 'a log tap with a numeric day: unreadable',
    type: 'LogQueueEntry',
    input: J({ d: 20260928, p: 'Fajr', t: 1 }),
  },
  {
    name: 'a coalesced tasbih run',
    type: 'TasbihQueueEntry',
    input: J({ a: 'inc', t: 1759000000000, n: 7 }),
  },
  {
    name: 'a tasbih bead an older widget queued (the epoch with a fraction)',
    type: 'TasbihQueueEntry',
    input: '{"a":"inc","t":1759123456789.9,"n":300}',
  },
  {
    name: 'an unknown tasbih action: unreadable',
    type: 'TasbihQueueEntry',
    input: J({ a: 'dec', t: 1 }),
  },
  {
    name: 'a run length as text is ignored, the tap kept',
    type: 'TasbihQueueEntry',
    input: J({ a: 'next', t: 5, n: '3' }),
  },
];

/**
 * The queues back to the app are arrays at the top level. One entry a
 * writer got wrong must cost that entry, not the queue: the iOS widget used
 * to decode the array whole, and a single bad tap emptied it.
 */
export const LIST_CASES: DecodeCase[] = [
  {
    name: 'a log queue with one entry another writer got wrong',
    type: 'LogQueueEntry',
    input: J([
      { d: '2026-09-28', p: 'Fajr', t: 1759000000000 },
      { d: '2026-09-28', p: 'Dhuhr', t: 'noon' },
      { d: '2026-09-28', p: 'Asr', t: 1759000100000 },
    ]),
  },
  {
    name: 'a tasbih queue with an action from a later version',
    type: 'TasbihQueueEntry',
    input: J([
      { a: 'inc', t: 1, n: 33 },
      { a: 'undo', t: 2 },
      { a: 'next', t: 3 },
      null,
      7,
    ]),
  },
  {
    name: 'a log queue written before and after the update',
    type: 'LogQueueEntry',
    input:
      '[{"d":"2026-09-28","p":"Fajr","t":1759000000000.25},{"d":"2026-09-28","p":"Dhuhr","t":1759000100000}]',
  },
  { name: 'an empty queue', type: 'TasbihQueueEntry', input: '[]' },
  {
    name: 'not a list: unreadable',
    type: 'LogQueueEntry',
    input: J({ d: '2026-09-28' }),
  },
];

// ── Time cases ──────────────────────────────────────────────────────────

export const HHMM_CASES = [
  '00:00',
  '05:12',
  '5:12',
  '23:59',
  '24:00',
  '12:60',
  '5:12 PM',
  '+5:12',
  '05:1',
  ' 05:12',
  '—',
  '',
  '٠٥:١٢',
  '5:12:00',
  ':12',
];

export const TEXT_MINUTES: (number | null)[] = [
  0,
  1,
  59,
  60,
  312,
  719,
  720,
  721,
  779,
  780,
  1215,
  1439,
  1445,
  -1,
  null,
];

// Written out rather than taken from `contractClock`, which asks Intl: the
// markers are the app's business (and tested against it in
// widgetContract.test.ts); these cases are about placing them, and must not
// change with the ICU data of whichever Node regenerates the file.
export const TEXT_CLOCKS: Record<string, unknown>[] = [
  { hour12: false },
  { hour12: true, am: 'AM', pm: 'PM' },
  { hour12: true, am: 'ص', pm: 'م' },
  { hour12: true, am: '上午', pm: '下午', periodFirst: true },
  { hour12: true },
  { hour12: true, am: '', pm: '' },
  { hour12: true, am: 'vorm.', pm: 'nachm.', periodFirst: true },
  // Urdu: a Latin marker in a right-to-left language, isolated.
  { hour12: true, am: 'AM', pm: 'PM', isolate: true },
  // A place on another clock: written two hours on (a saved Makkah, a phone
  // in Stockholm), half an hour back (a phone east of the place), and a
  // whole day round.
  { hour12: false, shiftMinutes: 120 },
  { hour12: true, am: 'AM', pm: 'PM', shiftMinutes: 120 },
  { hour12: false, shiftMinutes: -210 },
  { hour12: true, am: 'ص', pm: 'م', shiftMinutes: 765 },
];

/** Zones whose 2026 rules are settled in every tz database we meet. */
export const INSTANT_CASES: {
  zone: string;
  dateKey: string;
  minutes: number;
}[] = [
  { zone: 'UTC', dateKey: '2026-09-28', minutes: 312 },
  { zone: 'Europe/Stockholm', dateKey: '2026-09-28', minutes: 312 },
  // The clock goes back: 02:30 happens twice. The earlier one.
  { zone: 'Europe/Stockholm', dateKey: '2026-10-25', minutes: 150 },
  // The clock goes forward: 02:30 never happens. Moved past the gap.
  { zone: 'Europe/Stockholm', dateKey: '2026-03-29', minutes: 150 },
  { zone: 'Europe/Stockholm', dateKey: '2026-10-25', minutes: 1445 },
  { zone: 'Europe/Stockholm', dateKey: '2026-09-28', minutes: -5 },
  { zone: 'America/New_York', dateKey: '2026-11-01', minutes: 90 },
  { zone: 'America/New_York', dateKey: '2026-03-08', minutes: 150 },
  { zone: 'Asia/Kolkata', dateKey: '2026-09-28', minutes: 312 },
  // Half-hour daylight saving.
  { zone: 'Australia/Lord_Howe', dateKey: '2026-04-05', minutes: 100 },
  { zone: 'Australia/Lord_Howe', dateKey: '2026-10-04', minutes: 135 },
  // +12:45, and a gap at 02:45.
  { zone: 'Pacific/Chatham', dateKey: '2026-09-27', minutes: 170 },
  { zone: 'Pacific/Chatham', dateKey: '2026-09-28', minutes: 312 },
];

export const OFFSET_CASES: { zone: string; dateKey: string }[] = [
  { zone: 'UTC', dateKey: '2026-09-28' },
  { zone: 'Europe/Stockholm', dateKey: '2026-09-28' },
  { zone: 'Europe/Stockholm', dateKey: '2026-12-01' },
  { zone: 'Europe/Stockholm', dateKey: '2026-10-25' },
  { zone: 'America/New_York', dateKey: '2026-07-01' },
  { zone: 'America/New_York', dateKey: '2026-12-01' },
  { zone: 'Asia/Kolkata', dateKey: '2026-09-28' },
  { zone: 'Australia/Lord_Howe', dateKey: '2026-01-15' },
  { zone: 'Australia/Lord_Howe', dateKey: '2026-07-15' },
  { zone: 'Pacific/Chatham', dateKey: '2026-07-15' },
  { zone: 'Pacific/Chatham', dateKey: '2026-12-15' },
];

export const LOCAL_CASES: { zone: string; epochMs: number }[] = [
  { zone: 'Europe/Stockholm', epochMs: Date.UTC(2026, 9, 25, 0, 30) },
  { zone: 'Europe/Stockholm', epochMs: Date.UTC(2026, 9, 25, 1, 30) },
  { zone: 'Europe/Stockholm', epochMs: Date.UTC(2026, 8, 28, 22, 30) },
  { zone: 'Asia/Kolkata', epochMs: Date.UTC(2026, 8, 28, 18, 45) },
  { zone: 'Pacific/Chatham', epochMs: Date.UTC(2026, 8, 28, 11, 0) },
  { zone: 'America/New_York', epochMs: Date.UTC(2026, 10, 1, 5, 30) },
];

export const STALE_CASES: { zone: string; day: Json }[] = [
  {
    zone: 'Europe/Stockholm',
    day: { dateKey: '2026-09-28', utcOffsetMinutes: 120, prayers: [] },
  },
  {
    zone: 'Europe/Stockholm',
    day: { dateKey: '2026-09-28', utcOffsetMinutes: 60, prayers: [] },
  },
  { zone: 'Europe/Stockholm', day: { dateKey: '2026-09-28', prayers: [] } },
  {
    zone: 'Asia/Kolkata',
    day: { dateKey: '2026-09-28', utcOffsetMinutes: 120, prayers: [] },
  },
];

// ── The answers ─────────────────────────────────────────────────────────

type Reader = (input: unknown) => unknown;

function readerFor(type: string): Reader {
  const fn = (Contract as Record<string, unknown>)[`readWidgetContract${type}`];
  if (typeof fn !== 'function') throw new Error(`no reader for ${type}`);
  return fn as Reader;
}

function decodeList(type: string, input: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  return parsed.map(readerFor(type)).filter(x => x != null);
}

function decode(type: string, input: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    return null;
  }
  return readerFor(type)(parsed);
}

/**
 * The engine's own answers in another time zone.
 *
 * Jest hands each test file its own copy of `process.env`, so setting `TZ`
 * here never reaches V8 — the first version of this file recorded every
 * zone as the runner's. A separate Node, started in the zone, is the
 * engine answering for real. The program below is the same arithmetic as
 * src/widget/wallClock.ts (`utcOffsetMinutesAtNoon`, `contractDateKey`)
 * and as the Date constructor the app builds times with.
 */
const ZONE_PROGRAM = `
const jobs = JSON.parse(process.argv[1]);
const pad = n => String(n).padStart(2, '0');
const ymd = k => k.split('-').map(Number);
process.stdout.write(JSON.stringify(jobs.map(j => {
  if (j.kind === 'epoch') {
    const [y, m, d] = ymd(j.dateKey);
    return new Date(y, m - 1, d, 0, j.minutes, 0, 0).getTime();
  }
  if (j.kind === 'offset') {
    const [y, m, d] = ymd(j.dateKey);
    const west = new Date(y, m - 1, d, 12, 0, 0, 0).getTimezoneOffset();
    return west === 0 ? 0 : -west;
  }
  const at = new Date(j.epochMs);
  return {
    dateKey: at.getFullYear() + '-' + pad(at.getMonth() + 1) + '-' + pad(at.getDate()),
    minutes: at.getHours() * 60 + at.getMinutes(),
  };
})));
`;

/**
 * Issue #111: until when a card counts up from a prayer — `sinceAdhanEnd`.
 * The window, the halfway cut-off (odd gaps round down), off, and a next
 * time that is not after the prayer.
 */
const SINCE_CASES: { prayerAt: number; nextAt: number | null; window: number }[] = [
  { prayerAt: 780, nextAt: 990, window: 20 },
  { prayerAt: 780, nextAt: 990, window: 30 },
  { prayerAt: 1140, nextAt: 1165, window: 20 },
  { prayerAt: 1140, nextAt: 1161, window: 30 },
  { prayerAt: 1290, nextAt: 1291, window: 10 },
  { prayerAt: 300, nextAt: 380, window: 0 },
  { prayerAt: 300, nextAt: 300, window: 20 },
  { prayerAt: 300, nextAt: null, window: 20 },
  { prayerAt: -60, nextAt: 270, window: 30 },
];

/**
 * T16: whether logging is paused for a prayer — `logPaused`. Each edge:
 * the first prayer in, the one before it out, `to` exclusive, a pause
 * still on, two pauses on one day, the next day of an open pause (what a
 * block rolled by the widget asks), and a slot naming no prayer.
 */
const PAUSE_A = { from: { date: '2027-02-15', prayer: 'Asr' }, to: { date: '2027-02-17', prayer: 'Dhuhr' } };
const PAUSE_OPEN = { from: { date: '2027-02-15', prayer: 'Maghrib' } };
const PAUSE_MORNING = { from: { date: '2027-02-15', prayer: 'Fajr' }, to: { date: '2027-02-15', prayer: 'Dhuhr' } };
const PAUSE_BAD = { from: { date: '2027-02-15', prayer: 'Sunrise' } };
const PAUSE_CASES: { date: string; prayer: string; pauses: Json }[] = [
  { date: '2027-02-15', prayer: 'Asr', pauses: [PAUSE_A] },
  { date: '2027-02-15', prayer: 'Dhuhr', pauses: [PAUSE_A] },
  { date: '2027-02-16', prayer: 'Fajr', pauses: [PAUSE_A] },
  { date: '2027-02-17', prayer: 'Fajr', pauses: [PAUSE_A] },
  { date: '2027-02-17', prayer: 'Dhuhr', pauses: [PAUSE_A] },
  { date: '2027-02-14', prayer: 'Isha', pauses: [PAUSE_A] },
  { date: '2027-02-15', prayer: 'Isha', pauses: [PAUSE_OPEN] },
  { date: '2027-02-15', prayer: 'Asr', pauses: [PAUSE_OPEN] },
  { date: '2027-03-01', prayer: 'Fajr', pauses: [PAUSE_OPEN] },
  { date: '2027-02-15', prayer: 'Fajr', pauses: [PAUSE_MORNING, PAUSE_OPEN] },
  { date: '2027-02-15', prayer: 'Dhuhr', pauses: [PAUSE_MORNING, PAUSE_OPEN] },
  { date: '2027-02-15', prayer: 'Maghrib', pauses: [PAUSE_MORNING, PAUSE_OPEN] },
  { date: '2027-02-15', prayer: 'Sunrise', pauses: [PAUSE_OPEN] },
  { date: '2027-02-16', prayer: 'Fajr', pauses: [PAUSE_BAD] },
  { date: '2027-02-16', prayer: 'Fajr', pauses: [] },
];

type ZoneJob =
  | { kind: 'epoch'; dateKey: string; minutes: number }
  | { kind: 'offset'; dateKey: string }
  | { kind: 'local'; epochMs: number };

/** Answer each job in its zone: one Node per zone, results in input order. */
function inZones<R>(jobs: { zone: string; job: ZoneJob }[]): R[] {
  const out: R[] = new Array(jobs.length);
  const zones = [...new Set(jobs.map(j => j.zone))];
  for (const zone of zones) {
    const idx = jobs
      .map((j, i) => (j.zone === zone ? i : -1))
      .filter(i => i >= 0);
    const answers = JSON.parse(
      execFileSync(
        process.execPath,
        ['-e', ZONE_PROGRAM, JSON.stringify(idx.map(i => jobs[i].job))],
        { env: { ...process.env, TZ: zone }, encoding: 'utf8' },
      ),
    ) as R[];
    idx.forEach((i, k) => (out[i] = answers[k]));
  }
  return out;
}

/**
 * v2 → v1 at a moment, the way the native adapters must do it. English
 * scenarios only, and each day's offset pinned: the adapter ignores both,
 * and neither may make the recorded file differ between machines.
 */
async function adaptCases() {
  const scenarios = (await widgetScenarios()).filter(s => s.fixture);
  const adapt = (name: string, v2: WidgetContractPayload, now: WidgetNow) => {
    const read = Contract.readWidgetContractPayload(v2);
    if (!read) throw new Error(`scenario "${name}" did not read`);
    return {
      name,
      now,
      input: JSON.stringify(v2),
      expected: JSON.parse(JSON.stringify(widgetPayloadV1FromV2(read, now) ?? null)),
    };
  };
  const pinned = (v2: WidgetContractPayload) => {
    const out = JSON.parse(JSON.stringify(v2)) as WidgetContractPayload;
    for (const d of out.days) d.utcOffsetMinutes = 120;
    return out;
  };
  const cases = scenarios.map(s => adapt(s.name, pinned(s.v2), s.now));
  // The day after, with the app not run since: every block the widgets roll
  // on their own has to come from that day — the Hijri date included,
  // which a payload carrying one date showed a day stale.
  const every = scenarios.find(s => s.name === 'midday, 12-hour, every block');
  if (!every) throw new Error('no "every block" scenario');
  const [y, m, d] = every.now.todayKey.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1, 12);
  cases.push(
    adapt('the next day, past midnight, the app not run', pinned(every.v2), {
      todayKey: contractDateKey(next),
      nowMinutes: 30,
    }),
  );
  // The Hijri date set to change at Maghrib (`hijriFromMaghrib`): today's
  // until Maghrib with the night's handed over beside it, the next day's
  // from the minute of Maghrib, today's own again past midnight; no turn
  // on a day with no Maghrib; and no date at all once the night's day is
  // past what the payload carries.
  const turning = { ...pinned(every.v2), hijriFromMaghrib: true };
  const maghrib = turning.days[0].prayers.find(r => r.key === 'Maghrib')?.minutes;
  const isha = turning.days[0].prayers.find(r => r.key === 'Isha')?.minutes;
  if (maghrib == null || isha == null || (turning.hijriDays ?? []).length < 2) {
    throw new Error('"every block" needs a Maghrib, an Isha and two Hijri days');
  }
  const at = (nowMinutes: number): WidgetNow => ({ todayKey: every.now.todayKey, nowMinutes });
  const noMaghrib = JSON.parse(JSON.stringify(turning)) as WidgetContractPayload;
  for (const r of noMaghrib.days[0].prayers) if (r.key === 'Maghrib') delete r.minutes;
  const oneDate = JSON.parse(JSON.stringify(turning)) as WidgetContractPayload;
  oneDate.hijriDays = (oneDate.hijriDays ?? []).slice(0, 1);
  cases.push(
    adapt('hijri at maghrib: the minute before', turning, at(maghrib - 1)),
    adapt('hijri at maghrib: the minute of maghrib', turning, at(maghrib)),
    adapt('hijri at maghrib: between maghrib and isha', turning, at(Math.min(isha - 1, maghrib + 20))),
    adapt('hijri at maghrib: after isha', turning, at(Math.min(1439, isha + 30))),
    adapt('hijri at maghrib: past midnight, the app not run', turning, {
      todayKey: contractDateKey(next),
      nowMinutes: 30,
    }),
    adapt('hijri at maghrib: a day with no maghrib does not turn', noMaghrib, at(1380)),
    adapt('hijri at maghrib: no date for the night, none drawn', oneDate, at(maghrib + 5)),
    adapt('hijri at maghrib: no date for the night, before it', oneDate, at(maghrib - 5)),
    adapt('hijri at midnight (the default): the evening keeps the day', pinned(every.v2), at(maghrib + 20)),
  );
  return cases;
}

/**
 * The shared Live Activity payload at a moment, as each native must draw it
 * (step 1.5): the iOS ActivityKit content (LiveActivityV1.swift) and the
 * Android notification payload (LiveActivityV1.kt). Built from the same
 * scenarios' days, with every Android setting and word set to something a
 * reader could get wrong, and instants in UTC — the zone rules themselves
 * are held by the `instants` cases in six zones.
 */
async function liveActivityCases() {
  const scenarios = (await widgetScenarios()).filter(s => s.fixture);
  const utc: EpochOf = (dateKey, minutes) => {
    const [y, m, d] = dateKey.split('-').map(Number);
    return Date.UTC(y, m - 1, d, 0, minutes);
  };
  const one = (s: (typeof scenarios)[number], i: number, turn?: { name: string; now: WidgetNow }) => {
    const days = JSON.parse(JSON.stringify(s.v2.days)) as WidgetContractDay[];
    for (const d of days) d.utcOffsetMinutes = 120;
    const la: WidgetContractLiveActivity = {
      schemaVersion: 2,
      language: s.v2.language ?? 'en',
      clock: s.v2.clock ?? { hour12: false },
      days,
      hijri: days.map(d => ({ dateKey: d.dateKey, text: `Hijri ${d.dateKey}` })),
      ...(turn ? { hijriFromMaghrib: true } : {}),
      alertModes: [
        { key: 'Fajr', mode: 'adhan' },
        { key: 'Sunrise', mode: 'silent' },
        { key: 'Maghrib', mode: 'adhan' },
        // A weekday's own: on that day alone, whichever row is read from it.
        ...days.slice(0, 1).flatMap(d => [
          { key: 'Isha', mode: 'silent' as const, dateKey: d.dateKey },
          { key: 'Maghrib', mode: 'notification' as const, dateKey: d.dateKey },
        ]),
        ...days.slice(1, 2).map(d => ({ key: 'Fajr', mode: 'silent' as const, dateKey: d.dateKey })),
      ],
      appearance: {
        accentHex: '#5B4B9E',
        systemTinted: i % 2 === 0,
        systemAccent: i % 2 === 1,
        tinted: i % 3 === 0,
        design: (['timeline', 'countdown', 'markers'] as const)[i % 3],
      },
      android: {
        alertActionEnabled: true,
        aodActionEnabled: i % 2 === 0,
        adhanChannelId: 'adhan-makkah-alarm',
        adhanSoundId: 'makkah',
        defaultChannelId: 'prayer-times-tone',
      },
      words: {
        fgsText: 'Prayer countdown active',
        alertLabelAdhan: 'Adhan',
        alertLabelNotification: 'Alert',
        alertLabelSilent: 'Silent',
        alertOnceWord: 'once',
        aodHideLabel: 'Hide on lock screen',
        aodShowLabel: 'Show on lock screen',
        nowWord: 'Now',
        inWord: 'In',
        atWord: 'At',
        atPrayerBody: 'Prayer time',
      },
    };
    const read = Contract.readWidgetContractLiveActivity(la);
    if (!read) throw new Error(`scenario "${s.name}" did not read as a LiveActivity`);
    const now = turn?.now ?? s.now;
    return {
      name: turn?.name ?? s.name,
      now,
      zone: 'UTC',
      input: JSON.stringify(la),
      ios: JSON.parse(JSON.stringify(liveActivityIosContent(read, now, utc) ?? null)),
      android: JSON.parse(
        JSON.stringify(liveActivityAndroidPayload(read, now, utc) ?? null),
      ),
    };
  };
  const cases = scenarios.map((s, i) => one(s, i));
  // The Hijri date set to change at Maghrib: the notification is headed
  // with the next day's date from Maghrib, while it still counts to
  // tonight's ʿIshāʾ; before Maghrib and after ʿIshāʾ nothing differs.
  const every = scenarios.find(s => s.name === 'midday, 12-hour, every block');
  if (!every) throw new Error('no "every block" scenario');
  const maghrib = every.v2.days[0].prayers.find(r => r.key === 'Maghrib')?.minutes;
  const isha = every.v2.days[0].prayers.find(r => r.key === 'Isha')?.minutes;
  if (maghrib == null || isha == null) throw new Error('"every block" needs a Maghrib and an Isha');
  const at = (name: string, nowMinutes: number) =>
    one(every, 1, { name, now: { todayKey: every.now.todayKey, nowMinutes } });
  cases.push(
    at('hijri at maghrib: the minute before', maghrib - 1),
    at('hijri at maghrib: the minute of maghrib', maghrib),
    at('hijri at maghrib: after isha', Math.min(1439, isha + 30)),
  );
  return cases;
}

export async function buildFixtures() {
  const epochs = inZones<number>(
    INSTANT_CASES.map(c => ({
      zone: c.zone,
      job: { kind: 'epoch', dateKey: c.dateKey, minutes: c.minutes },
    })),
  );
  const offsets = inZones<number>(
    OFFSET_CASES.map(c => ({
      zone: c.zone,
      job: { kind: 'offset', dateKey: c.dateKey },
    })),
  );
  const locals = inZones<{ dateKey: string; minutes: number }>(
    LOCAL_CASES.map(c => ({
      zone: c.zone,
      job: { kind: 'local', epochMs: c.epochMs },
    })),
  );
  const staleDays = STALE_CASES.map(
    c =>
      readerFor('Day')(c.day) as { dateKey: string; utcOffsetMinutes?: number },
  );
  const staleNow = inZones<number>(
    STALE_CASES.map((c, i) => ({
      zone: c.zone,
      job: { kind: 'offset', dateKey: staleDays[i].dateKey },
    })),
  );
  return {
    about:
      'GENERATED from contract-tests/cases.ts by `npm run contract-fixtures` — do not edit. The answers the app gives; Swift and Kotlin must give the same.',
    adapt: await adaptCases(),
    since: SINCE_CASES.map(c => ({
      ...c,
      end: sinceAdhanEnd(c.prayerAt, c.nextAt, c.window),
    })),
    pause: PAUSE_CASES.map(c => ({
      ...c,
      paused: logPaused(
        c.date,
        c.prayer,
        Contract.readWidgetContractToday({ dateKey: c.date, pauses: c.pauses })?.pauses,
      ),
    })),
    liveActivity: await liveActivityCases(),
    decode: DECODE_CASES.map(c => ({
      ...c,
      expected: decode(c.type, c.input),
    })),
    lists: LIST_CASES.map(c => ({
      ...c,
      expected: decodeList(c.type, c.input),
    })),
    hhmm: HHMM_CASES.map(text => ({ text, minutes: minutesFromHHmm(text) })),
    text: TEXT_CLOCKS.flatMap(clock =>
      TEXT_MINUTES.map(minutes => ({
        minutes,
        clock,
        text: formatContractMinutes(
          minutes,
          readerFor('Clock')(clock) as never,
        ),
      })),
    ),
    instants: INSTANT_CASES.map((c, i) => ({ ...c, epochMs: epochs[i] })),
    offsets: OFFSET_CASES.map((c, i) => ({
      ...c,
      utcOffsetMinutes: offsets[i],
    })),
    local: LOCAL_CASES.map((c, i) => ({ ...c, ...locals[i] })),
    stale: STALE_CASES.map((c, i) => {
      const written = staleDays[i].utcOffsetMinutes;
      return { ...c, stale: written != null && written !== staleNow[i] };
    }),
  };
}
