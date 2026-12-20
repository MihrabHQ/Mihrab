/**
 * A METHOD PACK AGAINST THE BUILD'S OWN METHOD, at every place the pack
 * lists (`methodPackUse.ts`, "when a pack computes", 2).
 *
 * An authority is one a pack can stand in for only if the pack of the
 * revision this build computes gives, through the app's own source, the
 * very times the build's method does — every listed place, both schools,
 * across the years. Then a newer revision's pack changes what its method
 * changed and nothing else.
 *
 * Asked for by name, since it is twenty minutes of computing and needs
 * mihrab-methods' built packs:
 *
 *   MIHRAB_PACKS_DIR=../mihrab-methods/packs npx jest __tests__/methodPackEquivalence.test.ts
 *
 * (`MIHRAB_PACKS_ONLY=norway,saudi` for some of them; `MIHRAB_PACKS_SHARD=3/8`
 * for the fourth eighth of each one's places — Diyanet lists more than eight
 * thousand, hours of computing in one process, so its eight shards are run
 * side by side.) Skipped otherwise.
 * Run it before an authority is added to `PACK_ASR`, after a change to how
 * a source finds its place or to `localAdhan.ts`'s branches, and when the
 * app takes a new revision of a method.
 */
import fs from 'fs';
import path from 'path';
import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { evaluatePack, type MethodPack } from '../src/providers/methodPacks';
import * as use from '../src/providers/methodPackUse';
import * as compute from '../src/providers/methodPackCompute';
import { METHOD_REVISION } from '../src/providers/methodRevisions';
import type { CorrectionAuthority, Corrections } from '../src/providers/swedenCorrections';
import type { PrayerDataProviderId } from '../src/settings/types';
import { notePlaceZone } from '../src/providers/placeZone';

const DIR = process.env.MIHRAB_PACKS_DIR ? path.resolve(process.env.MIHRAB_PACKS_DIR) : '';
const have = DIR !== '' && fs.existsSync(path.join(DIR, 'index.json'));

/** The app's source for each authority's own places — and a second one, where another source serves the same places. */
const SOURCE: Partial<Record<CorrectionAuthority, PrayerDataProviderId | readonly PrayerDataProviderId[]>> = {
  morocco: 'habous',
  algeria: 'marw',
  indonesia: 'kemenag',
  tatarstan: 'dumrt',
  cdum: 'cdum',
  albania: 'kmsh',
  egypt: 'egypt',
  kuwait: 'kuwait',
  qatar: 'qatar',
  jordan: 'jordan',
  kazakhstan: 'kazakhstan',
  brunei: 'brunei',
  uae: 'uae',
  tunisia: 'tunisia',
  saudi: 'saudi',
  norway: 'norway',
  oman: 'oman',
  mjc: 'mjc',
  // Islamiska Förbundet's timetable. The places Diyanet lists in Sweden are Diyanet's, below.
  sweden: 'islamiska_forbundet',
  diyanet: 'diyanet',
  iggo: 'iggo',
  bulgaria: 'grandmufti',
  maldives: 'maldives',
  srilanka: 'srilanka',
  wifaq: 'wifaq',
  tehran: 'tehran',
  banuri: 'banuri',
};

/** The ids a reader can pick as a calculation method, for the authorities that have one (AlAdhan's numbers). */
const BY_HAND: Partial<Record<CorrectionAuthority, number>> = { morocco: 21, algeria: 19, indonesia: 20 };

/**
 * Places an authority lists that the app gives no reader: nobody stands where they are served
 * from. Named here so that a place newly out of reach is a failure, not a shorter comparison.
 */
const NO_READER: Partial<Record<CorrectionAuthority | `${CorrectionAuthority}:${PrayerDataProviderId}`, string[]>> = {
  // two islands the app's outline of the Emirates leaves out
  uae: ['Greater and Lesser Tunb', 'Abu Musa'],
};

/** Every 11th day of 2026–2028, and the days about a leap day and the clock changes. */
function dates(): Date[] {
  const out: Date[] = [];
  for (let t = Date.UTC(2026, 0, 1); t <= Date.UTC(2028, 11, 31); t += 11 * 86_400_000) {
    const d = new Date(t);
    out.push(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12));
  }
  for (const [y, m, d] of [[2028, 1, 28], [2028, 1, 29], [2028, 2, 1], [2027, 2, 27], [2027, 2, 28], [2027, 9, 30], [2027, 9, 31], [2027, 5, 21], [2027, 11, 21]]) {
    out.push(new Date(y, m, d, 12));
  }
  return out;
}

(have ? describe : describe.skip)('a pack of this build’s revision computes what the build does', () => {
  const index = have ? (JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')) as { global: string; packs: Record<string, { revision: number; pack: string }> }) : null;
  const only = process.env.MIHRAB_PACKS_ONLY?.split(',');

  beforeAll(() => {
    (globalThis as { fetch: unknown }).fetch = jest.fn(() => Promise.reject(new Error('offline')));
  });
  afterEach(() => use._resetMethodPackUseForTests());

  it('every authority a pack may stand in for has a source here', () => {
    expect(Object.keys(use.PACK_ASR).sort()).toEqual(Object.keys(SOURCE).sort());
  });

  const shard = /^(\d+)\/(\d+)$/.exec(process.env.MIHRAB_PACKS_SHARD ?? '');
  for (const [a, provider] of (Object.keys(use.PACK_ASR) as CorrectionAuthority[]).flatMap(x => [SOURCE[x]!].flat().map(p => [x, p] as const))) {
    if (only && !only.includes(a)) continue;
    it(`${a}, as ${provider} serves it`, async () => {
      const e = index!.packs[a];
      expect(e).toBeDefined();
      // A pack of another revision than this build's is not this comparison (the app is behind, or ahead).
      if (e.revision !== METHOD_REVISION[a]) {
        console.warn(`${a}: the pack is revision ${e.revision}, this build computes ${METHOD_REVISION[a]} — not compared`);
        return;
      }
      const pack = evaluatePack(fs.readFileSync(path.join(DIR, e.pack), 'utf8'), index!.global) as MethodPack;
      expect(pack?.authority).toBe(a);
      const list = require(`../src/providers/data/${a}Corrections.json`) as Corrections;
      // The second Asr's list, for the two whose timetable prints one.
      const extra = compute.packNeedsExtraList(pack) ? (require(`../src/providers/data/${a}ExtraCorrections.json`) as Corrections) : undefined;
      const days = dates();
      const served = jest.spyOn(compute, 'packInstants');
      const ask = (at: { latitude: number; longitude: number }, date: Date, school: number) =>
        fetchPrayerTimesUnified({ provider, ...at, date, calculationMethod: 'auto' as const, school, offline: true }).then(
          r => JSON.stringify(r.timings),
          err => `error: ${String(err?.message ?? err)}`,
        );
      /**
       * Whether the last question was answered by the pack. By whichever of its places the app's
       * source gave the reader: a source may give two listed places one point (Albania's towns
       * of one column, Brunei's Temburong and Brunei-Muara), and that choice is the source's.
       */
      const byPack = () => served.mock.results.some(r => r.value);
      /**
       * Where a reader of this place stands: at its point — or, where the point the authority
       * computes a place at is not ground the app serves (a zone computed off the coast), the
       * nearest spot around it that is.
       */
      const readerFor = async (place: { lat: number; lon: number }): Promise<{ latitude: number; longitude: number } | null> => {
        use._usePackForTests(a, pack, list, extra);
        for (const r of [0, 0.03, 0.08, 0.15, 0.3]) {
          for (const [dy, dx] of r === 0 ? [[0, 0]] : [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [r, -r], [-r, r], [-r, -r]]) {
            const at = { latitude: place.lat + dy, longitude: place.lon + dx };
            served.mockClear();
            const got = await ask(at, days[0], 0);
            if (!got.startsWith('error') && byPack()) return at;
          }
        }
        return null;
      };
      let differ = 0;
      let compared = 0;
      let viaPack = 0;
      // A reader near a place, whom the build gives that place's times, is given them by the pack too.
      let nearby = 0;
      const nearbyMissed: string[] = [];
      const unreached = new Set<string>();
      const examples: string[] = [];
      // `MIHRAB_PACKS_COUNTRY=SE`: one country's places of a long list (Diyanet's in Sweden).
      const country = process.env.MIHRAB_PACKS_COUNTRY;
      const places = (shard ? pack.places.filter((_, i) => i % Number(shard[2]) === Number(shard[1])) : pack.places).filter(p => !country || p.country === country);
      for (const place of places) {
        // Diyanet's method walks its summer rules on the clock the day is kept in, and a place's
        // table is printed on the place's own. Where the app does not know a far place's zone it
        // keeps the phone's (`placeZone.ts`): this machine's, here, for a table of Kazakhstan's.
        // That is the build's approximation and no part of the method, so the comparison is made
        // as for a reader whose place's zone is known — the one the pack lists the place in.
        if (a === 'diyanet' && typeof place.tz === 'string') notePlaceZone(place.lat, place.lon, place.tz);
        const at = await readerFor(place);
        if (!at) {
          unreached.add(String(place.name ?? place.id));
          continue;
        }
        for (const [dy, dx] of [[0.01, 0.004], [-0.006, -0.012]]) {
          const near = { latitude: at.latitude + dy, longitude: at.longitude + dx };
          use._resetMethodPackUseForTests();
          const [here, there] = [await ask(at, days[3], 0), await ask(near, days[3], 0)];
          // the build serves the neighbour another place, or the reader's own spot: not this comparison
          if (here !== there || here.startsWith('error')) continue;
          use._usePackForTests(a, pack, list, extra);
          served.mockClear();
          const packed = await ask(near, days[3], 0);
          nearby += 1;
          if (!byPack() || packed !== here) nearbyMissed.push(`${String(place.name)} (${dy}, ${dx})`);
        }
        for (const school of [0, 1]) {
          for (const date of days) {
            use._resetMethodPackUseForTests();
            const built = await ask(at, date, school);
            use._usePackForTests(a, pack, list, extra);
            served.mockClear();
            const packed = await ask(at, date, school);
            compared += 1;
            if (byPack()) viaPack += 1;
            if (built !== packed || built.startsWith('error')) {
              differ += 1;
              if (examples.length < 5) examples.push(`${String(place.name)} ${date.toDateString()} school ${school}\n  build ${built}\n  pack  ${packed}`);
            }
          }
        }
      }
      // The three whose method a reader can also choose by hand: that reader's times, at every
      // listed place, are what they were — the listed place's where the source finds it, the
      // method for the raw spot where it does not, and never the pack's place in its stead.
      const byHand = BY_HAND[a];
      let handCompared = 0;
      if (byHand) {
        for (const place of pack.places) {
          for (const hand of ['aladhan', 'local_adhan'] as const) {
            for (const school of [0, 1]) {
              for (const date of days.filter((_, i) => i % 9 === 0)) {
                const q = { provider: hand, latitude: place.lat, longitude: place.lon, date, calculationMethod: byHand, school, offline: true };
                const run = () => fetchPrayerTimesUnified(q).then(r => JSON.stringify(r.timings), err => `error: ${String(err?.message ?? err)}`);
                use._resetMethodPackUseForTests();
                const built = await run();
                use._usePackForTests(a, pack, list, extra);
                const packed = await run();
                handCompared += 1;
                if (built !== packed) {
                  differ += 1;
                  if (examples.length < 5) examples.push(`${String(place.name)} ${date.toDateString()} school ${school}, method ${byHand} by hand (${hand})\n  build ${built}\n  pack  ${packed}`);
                }
              }
            }
          }
        }
      }
      served.mockRestore();
      if (examples.length) console.warn(`${a}:\n${examples.join('\n')}`);
      console.warn(`${a} (${provider}${shard ? `, shard ${shard[0]}` : ''}): ${places.length} places, ${compared} days compared, ${viaPack} by the pack${handCompared ? `, ${handCompared} by hand` : ''}, ${differ} differ, ${nearby} neighbours on a place's times${nearbyMissed.length ? ` (${nearbyMissed.length} NOT by the pack: ${nearbyMissed.slice(0, 5).join('; ')})` : ''}${unreached.size ? `; no reader is given: ${[...unreached].join(', ')}` : ''}`);
      expect(differ).toBe(0);
      // Not an empty comparison: a reader at every listed place is answered, and by the pack on every day.
      expect([...unreached].sort()).toEqual((shard || country ? [...unreached] : [...(NO_READER[`${a}:${provider}`] ?? NO_READER[a] ?? [])]).sort());
      expect(viaPack).toBe(compared);
      expect(nearbyMissed).toEqual([]);
    }, 1_800_000);
  }
});
