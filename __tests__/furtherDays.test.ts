/**
 * The widgets' days after the app's last (widget/widgetFurther.ts): what the
 * payload hands the native side, and what the app itself writes when it is
 * opened then — for Kotlin and Swift to come to the same days
 * (FurtherDaysTest.kt, contract-tests/swift-further-days), at a place of each
 * kind in its own time zone. Written anew, after a change to the payload:
 *
 *   for z in Europe/Stockholm Europe/Oslo Africa/Casablanca Asia/Amman Asia/Jakarta Africa/Cairo Europe/Sofia Asia/Riyadh; do
 *     TZ=$z MIHRAB_WRITE_FURTHER=1 npx jest furtherDays; done
 */
import fs from 'fs';
import path from 'path';
import { getDatasetPrayerDayOrNull } from '../src/prayer/preparedTimetables';
import { injectIshraq } from '../src/prayer/ishraqTime';
import { hydrateMethodPackUse } from '../src/providers/methodPackUse';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { applyOffsets } from '../src/settings/prayerOffsets';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import type { TimingsMap } from '../src/types/prayer';
import { injectNightTimes } from '../src/utils/nightTimes';
import { addDays } from '../src/utils/prayerTimes';
import { buildWidgetPayload } from '../src/widget/buildWidgetPayload';
import { furtherFor } from '../src/widget/widgetFurther';
import { widgetPayloadV2FromV1 } from '../src/widget/widgetPayloadV2';

const FILE = path.join(__dirname, '../contract-tests/alerts/further-days.json');
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** As in furtherAlerts.test.ts; Europe's clocks change just after the app's thirty days. */
const PLACES: Record<string, { lat: number; lon: number; authority: string; from: string }> = {
  'Europe/Stockholm': { lat: 59.33, lon: 18.06, authority: 'sweden', from: '2027-02-24' },
  'Europe/Oslo': { lat: 59.91, lon: 10.75, authority: 'norway', from: '2027-02-24' },
  'Africa/Casablanca': { lat: 33.57, lon: -7.59, authority: 'morocco', from: '2026-11-10' },
  'Asia/Amman': { lat: 31.95, lon: 35.92, authority: 'jordan', from: '2026-10-18' },
  'Asia/Jakarta': { lat: -6.2, lon: 106.82, authority: 'indonesia', from: '2026-12-10' },
  'Africa/Cairo': { lat: 30.04, lon: 31.24, authority: 'egypt', from: '2026-10-05' },
  'Europe/Sofia': { lat: 42.7, lon: 23.32, authority: 'bulgaria', from: '2027-02-24' },
  'Asia/Riyadh': { lat: 24.69, lon: 46.72, authority: 'saudi', from: '2027-05-10' },
};
const place = PLACES[ZONE];
const WINDOW = 30;

type Offsets = typeof DEFAULT_SETTINGS.prayerOffsets;
const KINDS: Array<[string, { night?: true; ishraq?: 'minutes15' | 'altitude5'; offsets?: Partial<Offsets> }]> = [
  ['the six times', {}],
  ['the night marks, Ishrāq by the minute and minutes of the reader’s own', { night: true, ishraq: 'minutes15', offsets: { Asr: 4, Isha: -3 } }],
  ['Ishrāq by the sun’s height', { ishraq: 'altitude5' }],
];

const source = () => {
  const at = { latitude: place.lat, longitude: place.lon };
  return { provider: getEffectiveDataProvider(true, 'aladhan', at, 'auto'), ...at, calculationMethod: 'auto' as const, school: 0 as const };
};

/** The payload's days as the app writes them on `base`. */
async function written(base: Date, kind: (typeof KINDS)[number][1]) {
  const raw: TimingsMap[] = [];
  for (let i = 0; i < WINDOW; i++) raw.push(applyOffsets((await getDatasetPrayerDayOrNull({ ...source(), date: addDays(base, i) }))!.timings, { ...DEFAULT_SETTINGS.prayerOffsets, ...kind.offsets }));
  let week = injectNightTimes(raw, base);
  if (kind.ishraq) week = injectIshraq(week, base, kind.ishraq, { latitude: place.lat, longitude: place.lon });
  if (!kind.night) week = week.map(({ Midnight: _m, Lastthird: _l, Firstthird: _f, ...rest }) => rest as TimingsMap);
  const now = new Date(base.getTime() + 30 * 60_000);
  return widgetPayloadV2FromV1(buildWidgetPayload(week[0], week[1], now, 'Here', undefined, undefined, week), { clock: { hour12: false }, now }).days;
}

/** A day in one line: its date, its offset, and each row's minutes. */
type Written = Awaited<ReturnType<typeof written>>[number];
const line = (d: Written) => [d.dateKey, d.utcOffsetMinutes, ...[...d.prayers, ...(d.sunrise ? [d.sunrise] : []), ...(d.extras ?? [])].map(r => `${r.key}=${r.minutes}`)].join(' ');

(place ? it : it.skip)('what the app writes when it is opened after them', async () => {
  await hydrateMethodPackUse();
  const [y, m, d] = place.from.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  const further = await furtherFor(source(), base);
  expect(further?.place.authority).toBe(place.authority);
  const cases = [];
  for (const [kind, of] of KINDS) {
    const days = await written(base, of);
    // Ishrāq by the sun's height is not made natively: the rest of the day is.
    const known = (x: Written) => (of.ishraq === 'altitude5' ? { ...x, extras: (x.extras ?? []).filter(r => r.key !== 'Ishraq') } : x);
    // From the window's last day on; the first day of a write has a night it had to guess.
    const truth = (await written(addDays(base, WINDOW - 3), of)).slice(3, 3 + 21).map(known).map(line);
    expect(truth[0]).toContain(days[WINDOW - 1].dateKey.slice(0, 5));
    cases.push({ kind, days, further, after: truth });
  }
  const file: Record<string, unknown> = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  if (process.env.MIHRAB_WRITE_FURTHER) {
    file[ZONE] = cases;
    const rows = Object.entries(file).sort(([a], [b]) => (a < b ? -1 : 1)).map(([zone, of]) => `${JSON.stringify(zone)}: [\n${(of as object[]).map(c => JSON.stringify(c)).join(',\n')}\n]`);
    fs.writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
  }
  // The corrections in force are renewed by themselves (methods-sync.yml); the file has those it was written with.
  const asWritten = (c: unknown) => JSON.parse(JSON.stringify(c, (k, v) => (k === 'corrections' || k === 'to' ? undefined : v)));
  expect(asWritten(cases)).toEqual(asWritten(file[ZONE]));
});

it('nothing is handed over where the times are not by a method the native side has', async () => {
  await hydrateMethodPackUse();
  expect(await furtherFor({ provider: 'aladhan', latitude: 40.71, longitude: -74.0, calculationMethod: 'auto', school: 0 }, new Date(2027, 0, 5))).toBeNull();
});
