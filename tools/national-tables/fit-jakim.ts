/**
 * Fits JAKIM's zones to their tables: `src/providers/data/jakimMethodZones.json`,
 * read by `src/providers/malaysiaMethod.ts` (whose header says what a fit is:
 * per prayer a margin and up to three points, the latest of them taken and
 * the minute rounded up).
 *
 *   npx tsx tools/national-tables/fit-jakim.ts            how many minutes each zone's fit prints, over the days held
 *   npx tsx tools/national-tables/fit-jakim.ts 43 53 60   fits those zones on the days held, and writes them
 *   npx tsx tools/national-tables/fit-jakim.ts --half 43  the same on every other day, and says what the days left out give (writes nothing)
 *
 * Not for Kedah's zones 6 to 11, which are KDH01's times and whole minutes a
 * Hijri month: `fit-kedah.py`.
 *
 * For when a state redraws its zones (Selangor's and Sarawak's, 1 January
 * 2027) — run it with a whole year held, in January.
 *
 * Moving a point east is the same as a smaller margin (four minutes a
 * degree), so the search is over latitudes, and the points' longitudes
 * against the first's; the margin is then the one that prints most days.
 */
import fs from 'node:fs';
import path from 'node:path';
import { jakimRawMinutes } from '../../src/providers/malaysiaMethod';
import { JAKIM_ZONES } from './jakim-zones';
import { ROOT } from './write';

const FILE = path.join(ROOT, 'src/providers/data/jakimMethodZones.json');
type Fit = { c: [number, number[][]][]; asr0h?: number };
const zones = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, Fit>; // or `of` another zone: the method reads both
/** The module's own table, which a trial fit is put into. */
const live = require(FILE) as Record<string, Fit>;
const TRIAL = 'trial';

type Day = { y: number; m: number; d: number; printed: number[] };
function daysOf(id: number): Day[] {
  const file = path.join(ROOT, 'data/prayer-times/malaysia/v1/cities', `${id}.json`);
  const days = (JSON.parse(fs.readFileSync(file, 'utf8')) as { days: Record<string, string[]> }).days;
  // A zone that changed on 1 January is fitted on the days since.
  const year = Object.keys(days).sort().pop()!.slice(0, 4);
  return Object.entries(days).filter(([k]) => k.startsWith(year)).map(([k, row]) => {
    const [y, m, d] = k.split('-').map(Number);
    return { y, m: m - 1, d, printed: row.slice(1).map(t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) - 480) };
  });
}

/** One point's exact times, no margin, for each day. */
function pointTimes(days: Day[], lat: number, lon: number, asr0h: boolean): number[][] {
  live[TRIAL] = { c: Array.from({ length: 6 }, () => [0, [[lat, lon]]] as [number, number[][]]), ...(asr0h ? { asr0h: 1 } : {}) };
  return days.map(({ y, m, d }) => jakimRawMinutes(TRIAL as unknown as number, y, m, d)!);
}

/** The margin that prints most days, and how many: each day asks for one in (printed − 1 − t, printed − t]. */
function best(t: number[], printed: number[]): [number, number] {
  const ends: [number, number][] = [];
  t.forEach((x, i) => ends.push([printed[i] - 1 - x, 1], [printed[i] - x, -1]));
  ends.sort((a, b) => a[0] - b[0]);
  let n = 0, top = -1, at = 0;
  for (let i = 0; i < ends.length; i++) {
    n += ends[i][1];
    if (n > top) [top, at] = [n, (ends[i][0] + (ends[i + 1]?.[0] ?? ends[i][0])) / 2];
  }
  return [top, at];
}

const STEP = 0.05;
function fit(id: number, days: Day[]): Fit {
  const zone = JAKIM_ZONES.find(z => z.id === id)!;
  const lat0 = zone.towns[0][1], lon0 = zone.towns[0][2];
  const lats = Array.from({ length: 61 }, (_, i) => Number((lat0 + (i - 30) * STEP).toFixed(4)));
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const one = (asr0h: boolean) => lats.map(lat => pointTimes(days, lat, lon0, asr0h));
  const grids = { 0: one(false), 1: one(true) };
  let asr0h = 0;
  const c = [0, 1, 2, 3, 4, 5].map(k => {
    let found: { n: number; m: number; pts: [number, number][]; g: number } = { n: -1, m: 0, pts: [], g: 0 };
    for (const g of k === 3 ? ([0, 1] as const) : ([0] as const)) {
      const T = grids[g].map(rows => rows.map(r => r[k]));
      const printed = days.map(x => x.printed[k]);
      const pick = k === 1 ? Math.min : Math.max;
      const score = (pts: [number, number][]) => best(days.map((_, i) => pick(...pts.map(([a, dl]) => T[a][i] - 4 * dl))), printed);
      for (let count = 1; count <= (k === 2 ? 1 : 3); count++) {
        let pts: [number, number][] = [], n = -1, m = 0;
        // Every latitude alone first; then the best so far with a point added, moved about.
        if (count === 1) lats.forEach((_, a) => { const [s, mm] = score([[a, 0]]); if (s > n) [pts, n, m] = [[[a, 0]], s, mm]; });
        else for (let start = 0; start < 6; start++) {
          let p: [number, number][] = [...found.pts.slice(0, count - 1), [Math.floor(rnd() * lats.length), (rnd() - 0.5) * 0.3]];
          let [s, mm] = score(p);
          for (let i = 0; i < 700; i++) {
            const w = i < 350 ? 1 : 0.25;
            const q = p.map(([a, dl], j) => (rnd() < 0.6
              ? [Math.min(lats.length - 1, Math.max(0, a + Math.round((rnd() - 0.5) * 14 * w))), j ? dl + (rnd() - 0.5) * 0.12 * w : 0]
              : [a, dl])) as [number, number][];
            const [s2, m2] = score(q);
            if (s2 >= s) [p, s, mm] = [q, s2, m2];
          }
          if (s > n) [pts, n, m] = [p, s, mm];
        }
        // A further point has to earn its place: a day in a hundred.
        if (n > found.n + (count > 1 ? days.length / 100 : 0) && (found.g === g || n > found.n)) found = { n, m, pts, g };
        if (found.n === days.length) break;
      }
      if (found.n === days.length) break;
    }
    if (k === 3) asr0h = found.g;
    return [Number(found.m.toFixed(5)), found.pts.map(([a, dl]) => [lats[a], Number((lon0 + dl).toFixed(4))])] as [number, number[][]];
  });
  return { c, ...(asr0h ? { asr0h: 1 } : {}) };
}

/** Times printed, times within a minute, times in all — through the method itself. */
function check(f: Fit, days: Day[]): { same: number; one: number; all: number; by: number[] } {
  live[TRIAL] = f;
  const out = { same: 0, one: 0, all: 0, by: [0, 0, 0, 0, 0, 0] };
  for (const { y, m, d, printed } of days) {
    jakimRawMinutes(TRIAL as unknown as number, y, m, d)!.forEach((x, k) => {
      const off = Math.abs(Math.ceil(x - 1e-9) - printed[k]);
      out.all++;
      if (off === 0) out.same++;
      else out.by[k]++;
      if (off <= 1) out.one++;
    });
  }
  return out;
}
const say = (id: number, r: ReturnType<typeof check>) =>
  console.log(`${String(id).padStart(2)} ${JAKIM_ZONES.find(z => z.id === id)!.code}  ${((100 * r.same) / r.all).toFixed(1)} % exact, ${((100 * r.one) / r.all).toFixed(1)} % within a minute; off by prayer ${r.by.join(' ')}`);

if (require.main === module) {
  const args = process.argv.slice(2);
  const half = args[0] === '--half';
  const ids = (half ? args.slice(1) : args).map(Number);
  if (!ids.length) for (const z of JAKIM_ZONES) zones[z.id] ? say(z.id, check(zones[z.id], daysOf(z.id))) : console.log(`${z.id} ${z.code}  no fit`);
  for (const id of ids) {
    const days = daysOf(id);
    const f = fit(id, half ? days.filter((_, i) => i % 2 === 0) : days);
    say(id, check(f, half ? days.filter((_, i) => i % 2 === 1) : days));
    if (!half) zones[id] = f;
  }
  if (ids.length && !half) fs.writeFileSync(FILE, `${JSON.stringify(zones)}\n`);
}
