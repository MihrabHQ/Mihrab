/**
 * THE APP'S SIDE: the same places and days through the app's own path — `fetchPrayerTimesUnified`
 * with the source and Asr a user would pick — set beside what mihrab-methods says (`expected.ts`).
 *
 * Runs under jest (the app's code needs its transform) in ONE time zone, the phone's: TZ is the
 * zone of the places it checks (AVM_TZ), as a phone standing in that place would be. Writes the
 * mismatches to OUT/result-<zone>.json for `report.ts`.
 *
 *   TZ=Asia/Colombo AVM_TZ=Asia/Colombo OUT=/tmp/avm npx jest -c tools/app-vs-methods/jest.config.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fetchPrayerTimesUnified } from '../../src/providers/fetchPrayerTimes';
import { providerHidesHanafiAsr } from '../../src/settings/providerUi';
import { UAE_AREAS, uaeZoneFor } from '../../src/providers/uaeTimetable';
import { ALBANIA_TOWNS, BULGARIA_TOWNS } from '../../src/providers/balkanTowns';
import KEMENAG_PLACES from '../../src/providers/data/kemenagPlaces.json';
import IF_TOWNS from '../../src/providers/islamiskaForbundetCoords.json';

// The general source is the network's: a place the app's own source declines would be asked there,
// and the answer here is "not covered", at once, not a retried request.
jest.mock('../../src/providers/aladhan', () => {
  const no = () => Promise.reject(new Error('NOT_COVERED'));
  return { fetchAladhanTimes: no, fetchAladhanCalendar: no };
});

const OUT = path.resolve(process.env.OUT ?? '/tmp/avm');
const ZONE = process.env.AVM_TZ ?? '';
const KEYS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
/** The schools a reader may keep, for each Asr asked: the printed one is the app's answer whatever the school. */
const SCHOOLS = { printed: [0, 1], shafii: [0], hanafi: [1] } as const;

type Expected = {
  authority: string;
  provider: string;
  appShift: { prayer: string; minutes: number } | null;
  places: Record<string, { name: string; lat: number; lon: number; tz: string; days: Record<string, Record<string, string>> }>;
};
type Mismatch = { authority: string; place: string; date: string; asr: string; prayer: string; app: string; methods: string };

/**
 * Where a reader of this place stands. Mostly its own point. The Emirates' zones are found through
 * the Authority's named areas (the nearest area's zone), and a zone's computation point can lie
 * nearer another zone's area, or offshore: there the reader stands in the first of the zone's own
 * areas that the app gives back to it. Albania's and Bulgaria's places are reference points on
 * Tirana's or Sofia's latitude, not the towns: there the reader stands in the town, which the app
 * knows (its own town lists). Indonesia's are the Ministry's computation points; the reader stands
 * at the regency itself (kemenagPlaces.json), which the app finds and then computes at that point.
 * Sweden: a few of Islamiska Förbundet's tables are computed away from the town (Ystad's 43 km west);
 * the reader stands in the town (islamiskaForbundetCoords.json).
 */
function standingPoint(authority: string, key: string, p: { name: string; lat: number; lon: number }): { lat: number; lon: number } {
  if (authority === 'sweden') {
    const t = (IF_TOWNS as Record<string, { lat: number; lng: number }>)[p.name];
    if (t) return { lat: t.lat, lon: t.lng };
  }
  if (authority === 'uae') {
    const a = UAE_AREAS.find(x => String(x.zone) === key && String(uaeZoneFor(x.lat, x.lon).id) === key);
    if (a) return { lat: a.lat, lon: a.lon };
  }
  if (authority === 'indonesia') {
    const r = (KEMENAG_PLACES as { id: number; lat: number; lon: number }[]).find(x => String(x.id) === key);
    if (r) return { lat: r.lat, lon: r.lon };
  }
  const towns = authority === 'albania' ? ALBANIA_TOWNS : authority === 'bulgaria' ? BULGARIA_TOWNS : null;
  const town = towns?.find(t => String(t.id) === key);
  if (town) return { lat: town.lat, lon: town.lon };
  return p;
}

const shift = (t: string, by: number) => {
  const m = (((Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + by) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const hhmm = (s: string) => (s.match(/(\d{1,2}):(\d{2})/) ?? []).slice(1, 3).map(x => x.padStart(2, '0')).join(':');

beforeAll(() => {
  // Nothing in this check is from the network: the app's own arithmetic, offline.
  (global as { fetch?: unknown }).fetch = () => Promise.reject(new Error('no network in app-vs-methods'));
});

test(`the app gives mihrab-methods' minutes (${ZONE || 'no zone'})`, async () => {
  expect(ZONE).toBe(process.env.TZ);
  const files = fs.readdirSync(OUT).filter(f => /^[a-z]+\.json$/.test(f) && f !== 'waiting.json');
  const mismatches: Mismatch[] = [];
  const counts: Record<string, { times: number; off: number }> = {};
  /** authority → place → days the app's own source declines (it would ask the network there). */
  const notCovered: Record<string, Record<string, number>> = {};
  /** authority → place → times that differ (the mismatch list itself is capped). */
  const offByPlace: Record<string, Record<string, number>> = {};
  for (const f of files) {
    const e = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')) as Expected;
    const one = Object.values(Object.values(e.places)[0]?.days ?? {})[0]?.printed != null;
    if (one !== providerHidesHanafiAsr(e.provider as never))
      throw new Error(
        `${e.authority}: tools/app-vs-methods/authorities.ts says ${one ? 'one Asr' : 'both Asrs'}, the app (providerHidesHanafiAsr) ${one ? 'offers both' : 'serves one'}`,
      );
    for (const [key, p] of Object.entries(e.places)) {
      if (p.tz !== ZONE) continue;
      const c = (counts[e.authority] ??= { times: 0, off: 0 });
      const at = standingPoint(e.authority, key, p);
      for (const [date, byAsr] of Object.entries(p.days)) {
        const [y, m, d] = date.split('-').map(Number);
        for (const [asr, line] of Object.entries(byAsr)) for (const school of SCHOOLS[asr as keyof typeof SCHOOLS]) {
          const want = line.split(' ');
          let got: Record<string, string>;
          try {
            const r = await fetchPrayerTimesUnified({
              provider: e.provider,
              latitude: at.lat,
              longitude: at.lon,
              date: new Date(y, m - 1, d, 12),
              calculationMethod: 'auto',
              school,
            } as never);
            got = (r as { timings: Record<string, string> }).timings;
          } catch (err) {
            if (/NOT_COVERED|AlAdhan/.test(String(err))) {
              const n = (notCovered[e.authority] ??= {});
              n[key] = (n[key] ?? 0) + 1;
              continue;
            }
            got = Object.fromEntries(KEYS.map(k => [k, `error: ${String(err).slice(0, 80)}`]));
          }
          KEYS.forEach((k, i) => {
            c.times++;
            let app = got[k] == null ? 'missing' : hhmm(got[k]) || got[k];
            if (e.appShift?.prayer === k && /^\d\d:\d\d$/.test(app)) app = shift(app, -e.appShift.minutes);
            if (app !== want[i]) {
              c.off++;
              const po = (offByPlace[e.authority] ??= {});
              po[key] = (po[key] ?? 0) + 1;
              if (po[key] <= 12 && mismatches.length < 2000)
                mismatches.push({ authority: e.authority, place: key, date, asr: `${asr}/school ${school}`, prayer: k, app, methods: want[i] });
            }
          });
        }
      }
    }
  }
  fs.writeFileSync(
    path.join(OUT, `result-${ZONE.replace(/[^A-Za-z0-9]+/g, '_')}.json`),
    JSON.stringify({ zone: ZONE, counts, offByPlace, notCovered, mismatches }),
  );
  // The report decides pass or fail across every zone; a crash here is still a failure.
}, 3_600_000);
