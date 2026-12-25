/**
 * Every listed place as the app itself computes it, by its routing and with
 * its lists, for both Asrs, beside what it hands the native side to compute it
 * with (nativeDays.ts). Written out for contract-tests/native-methods/as-the-app.sh,
 * which says how it is run; in the suite, one place of each kind of figure.
 */
import fs from 'fs';
import path from 'path';
import { dayWorkedOut, nativePlaceFor } from '../src/providers/nativeDays';
import { patternDays } from '../src/notifications/furtherAlerts';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { hydrateMethodPackUse } from '../src/providers/methodPackUse';
import { CORRECTION_AUTHORITIES } from '../src/providers/swedenCorrections';
import { addDays, onDeviceClock } from '../src/utils/prayerTimes';

const DAY = 86_400_000;
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const sourceAt = (lat: number, lon: number, school: 0 | 1, provider?: string) => {
  const coords = { latitude: lat, longitude: lon };
  return { provider: (provider ?? getEffectiveDataProvider(true, 'aladhan', coords, 'auto')) as ReturnType<typeof getEffectiveDataProvider>, ...coords, calculationMethod: 'auto' as const, school };
};
const localDay = (ymd: string): Date => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
};

beforeAll(() => hydrateMethodPackUse());

const FROM = process.env.MIHRAB_LISTED_DAYS;
const TO = process.env.MIHRAB_APP_DAYS;
(FROM && TO ? it : it.skip)('written out, for the places in this zone', async () => {
  for (const a of CORRECTION_AUTHORITIES) {
    const file = path.join(FROM!, `${a}.json`);
    if (!fs.existsSync(file)) continue;
    const { from, days, places } = JSON.parse(fs.readFileSync(file, 'utf8')) as { from: string; days: number; places: Array<{ id: string; lat: number; lon: number; tz: string }> };
    const here = places.filter(p => p.tz === ZONE);
    const every = Math.max(1, Math.floor(here.length / 60));
    const rows: string[] = [];
    for (const [i, p] of here.entries()) {
      if (i % every) continue;
      for (const school of [0, 1] as const) {
        const start = localDay(from);
        const source = sourceAt(p.lat, p.lon, school, a === 'diyanet' ? 'diyanet' : undefined);
        const place = await nativePlaceFor(source, addDays(start, 5));
        if (!place) {
          rows.push(JSON.stringify({ id: p.id, school, none: true }));
          continue;
        }
        const out: unknown[] = [];
        const step = days > 400 ? 4 : 1;
        for (let d = 1; d < days; d += d < 12 ? 1 : step) {
          const date = addDays(start, d);
          const day = await dayWorkedOut(source, date);
          const whole = day && patternDays([onDeviceClock(day.timings, date, day.clock)], date);
          if (whole) out.push(whole[0]);
        }
        rows.push(JSON.stringify({ id: p.id, zone: ZONE, school, place, days: out }));
      }
    }
    if (rows.length) fs.writeFileSync(path.join(TO!, `${a}-${ZONE.replace(/\//g, '_')}.jsonl`), rows.join('\n') + '\n');
  }
}, 3_600_000);

/** One of each kind: the point the app computes and the figures it hands over. */
it.each([
  ['maldives', 4.17, 73.51, 'prayerMinutes'],
  ['srilanka', 6.95, 79.86, 'prayerMinutes'],
  ['uae', 24.206, 55.5298, 'fajrMinutes'],
  ['tunisia', 36.8, 10.18, 'dipDeg'],
  ['iggo', 48.21, 16.34, 'ishaDeg'],
  ['diyanet', 41.01, 28.95, 'prayerPoints'],
  ['jordan', 31.95, 35.92, 'fajrMinutes'],
  ['morocco', 33.57, -7.59, 'dipDeg'],
] as const)('%s hands over its own figures', async (authority, lat, lon, figure) => {
  const place = await nativePlaceFor(sourceAt(lat, lon, 0), new Date(Date.UTC(2027, 0, 5) + DAY / 2));
  expect(place?.authority).toBe(authority);
  expect(place?.[figure]).toBeDefined();
});

it('a reader of the Asr a table does not print is not answered for, where the app has it from another list', async () => {
  const day = new Date(2027, 0, 5);
  expect(await nativePlaceFor(sourceAt(6.95, 79.86, 1), day)).toBeNull();
  expect(await nativePlaceFor(sourceAt(6.95, 79.86, 0), day)).not.toBeNull();
});
