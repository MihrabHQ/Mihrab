/**
 * The correction lists: for each authority whose method the phone computes
 * — Sweden (Islamiska Förbundet's tables, which are Diyanet's), Diyanet
 * worldwide, Morocco, Algeria, Indonesia, Tatarstan, Russia's Central
 * Muftiate, Albania, Bulgaria, Egypt, Kuwait, Qatar, Jordan, Kazakhstan,
 * Brunei, Pakistan's Jamia Banuri Town, the United Arab Emirates, Iran,
 * the United Kingdom's Wifaqul Ulama, Tunisia, Saudi Arabia, Norway, the
 * Maldives and Oman — the few
 * times the authority's
 * own program puts on the other side of a minute's rounding point from the
 * method. Each entry moves one printed time of one point on one date by a
 * minute. The lists are written by MihrabHQ/mihrab-methods
 * (`npm run corrections -- <authority>`) from the authorities' tables and
 * cover the dates those do; with them the method is on every printed minute.
 *
 * Bundled with the build (`data/<authority>Corrections.json`); a newer list
 * certified for the same method can replace one at run time
 * (`methodCurrency.ts`).
 */
import { extraKey, isExtraAuthority } from './extraCorrections';
import { BULGARIA_SUN_YEAR } from './bulgariaMethod';
import { MALDIVES_LIST_YEAR } from './maldivesMethod';
import { SRILANKA_LIST_YEAR } from './srilankaMethod';

type Key = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type Corrections = { from: string; to: string; points: Record<string, string[]> };
export type CorrectionAuthority = 'sweden' | 'diyanet' | 'morocco' | 'algeria' | 'indonesia' | 'tatarstan' | 'cdum' | 'albania' | 'bulgaria' | 'egypt' | 'kuwait' | 'qatar' | 'jordan' | 'kazakhstan' | 'brunei' | 'banuri' | 'uae' | 'tehran' | 'wifaq' | 'tunisia' | 'saudi' | 'norway' | 'maldives' | 'oman' | 'srilanka' | 'mjc' | 'iggo';
export const CORRECTION_AUTHORITIES: readonly CorrectionAuthority[] = ['sweden', 'diyanet', 'morocco', 'algeria', 'indonesia', 'tatarstan', 'cdum', 'albania', 'bulgaria', 'egypt', 'kuwait', 'qatar', 'jordan', 'kazakhstan', 'brunei', 'banuri', 'uae', 'tehran', 'wifaq', 'tunisia', 'saudi', 'norway', 'maldives', 'oman', 'srilanka', 'mjc', 'iggo'];

export type CorrectionsIndex = Map<string, Map<string, Partial<Record<Key, number>>>>;

// The bundled lists are read when an authority is first asked about, not
// when this module loads: it loads at launch, on the way to the first
// times, and Diyanet's list alone was 5 ms of the start for a reader its
// places never cover (tools/startup-trace).
const BUNDLED: Record<CorrectionAuthority, () => Corrections> = {
  sweden: () => require('./data/swedenCorrections.json') as Corrections,
  diyanet: () => require('./data/diyanetCorrections.json') as Corrections,
  morocco: () => require('./data/moroccoCorrections.json') as Corrections,
  algeria: () => require('./data/algeriaCorrections.json') as Corrections,
  indonesia: () => require('./data/indonesiaCorrections.json') as Corrections,
  tatarstan: () => require('./data/tatarstanCorrections.json') as Corrections,
  cdum: () => require('./data/cdumCorrections.json') as Corrections,
  albania: () => require('./data/albaniaCorrections.json') as Corrections,
  bulgaria: () => require('./data/bulgariaCorrections.json') as Corrections,
  egypt: () => require('./data/egyptCorrections.json') as Corrections,
  kuwait: () => require('./data/kuwaitCorrections.json') as Corrections,
  qatar: () => require('./data/qatarCorrections.json') as Corrections,
  jordan: () => require('./data/jordanCorrections.json') as Corrections,
  kazakhstan: () => require('./data/kazakhstanCorrections.json') as Corrections,
  brunei: () => require('./data/bruneiCorrections.json') as Corrections,
  banuri: () => require('./data/banuriCorrections.json') as Corrections,
  uae: () => require('./data/uaeCorrections.json') as Corrections,
  tehran: () => require('./data/tehranCorrections.json') as Corrections,
  wifaq: () => require('./data/wifaqCorrections.json') as Corrections,
  tunisia: () => require('./data/tunisiaCorrections.json') as Corrections,
  saudi: () => require('./data/saudiCorrections.json') as Corrections,
  norway: () => require('./data/norwayCorrections.json') as Corrections,
  maldives: () => require('./data/maldivesCorrections.json') as Corrections,
  srilanka: () => require('./data/srilankaCorrections.json') as Corrections,
  mjc: () => require('./data/mjcCorrections.json') as Corrections,
  iggo: () => require('./data/iggoCorrections.json') as Corrections,
  oman: () => require('./data/omanCorrections.json') as Corrections,
};
const inForce: Partial<Record<CorrectionAuthority, Corrections>> = {};
const listInForce = (authority: CorrectionAuthority): Corrections =>
  (inForce[authority] ??= BUNDLED[authority]());
const indexes: Partial<Record<CorrectionAuthority, CorrectionsIndex>> = {};

/** A list, by point and date: what `correctionFor` looks an entry up in (and `methodPackUse.ts`, for a pack's list). */
export function indexCorrections(from: Corrections): CorrectionsIndex {
  const out: CorrectionsIndex = new Map();
  for (const [point, entries] of Object.entries(from.points)) {
    const byDate = new Map<string, Partial<Record<Key, number>>>();
    for (const e of entries) {
      const [date = '', key, step] = e.split(' ');
      byDate.set(date, { ...byDate.get(date), [key as Key]: Number(step) });
    }
    out.set(point, byDate);
  }
  return out;
}

const dateKeyOf = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * The authorities whose table is printed again every year, with the year
 * whose entries stand for every other — mihrab-methods' `REPEATS` and
 * `REPEATS_BY_MONTH_DAY` (core/compute.ts) — and the first day of the
 * tables checked, from which the list is the table's minute.
 *
 *   Bulgaria — the Office prints 2026's table every year, and its method
 *   takes 2026's sun on the same day of the year, so outside the list's
 *   span 2026's correction for that day is the table's minute.
 *   The Maldives — the Ministry's table is one year, by the month and the
 *   day, and its method takes 1970's sun on the same month and day; the
 *   list is written for 2028 (a leap year, so it holds 29 February), and
 *   stands for the same month and day of every year.
 */
const REPEATS: Partial<Record<CorrectionAuthority, { year: number; byMonthDay?: true; from: string }>> = {
  bulgaria: { year: BULGARIA_SUN_YEAR, from: '2026-01-01' },
  maldives: { year: MALDIVES_LIST_YEAR, byMonthDay: true, from: '2026-01-01' },
  // Sri Lanka — ACJU's table, the same arrangement as the Maldives' (1972's sun).
  srilanka: { year: SRILANKA_LIST_YEAR, byMonthDay: true, from: '2026-01-01' },
};

/** From which day an authority's list is the table's minute every year after, or null where the list covers only its own span. */
export function repeatsFrom(authority: CorrectionAuthority): string | null {
  return REPEATS[authority]?.from ?? null;
}

/** The minutes to add to a point's printed times on a date (month 0-based), if any. */
export function correctionFor(
  authority: CorrectionAuthority,
  lat: number,
  lon: number,
  year: number,
  month: number,
  day: number,
): Partial<Record<Key, number>> | undefined {
  const list = listInForce(authority);
  const index = (indexes[authority] ??= indexCorrections(list));
  let date = dateKeyOf(year, month, day);
  const repeats = REPEATS[authority];
  if (repeats !== undefined && (date < list.from || date > list.to)) {
    if (repeats.byMonthDay) {
      // the same month and day in the year the list is written for
      date = `${String(repeats.year).padStart(4, '0')}${date.slice(4)}`;
    } else {
      // the same day of the year in the year the table is
      const at = new Date(Date.UTC(year, month, day) + (Date.UTC(repeats.year, 0, 1) - Date.UTC(year, 0, 1)));
      date = dateKeyOf(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
    }
  }
  return index.get(`${lat.toFixed(3)},${lon.toFixed(3)}`)?.get(date);
}

/** One point's corrections in force and the dates the list covers, as the list has them. */
export function pointList(authority: CorrectionAuthority, lat: number, lon: number): { from: string; to: string; entries: readonly string[] } {
  const { from, to, points } = listInForce(authority);
  return { from, to, entries: points[`${lat.toFixed(3)},${lon.toFixed(3)}`] ?? [] };
}

/** A list's identity: the dates it covers and how many times it moves (as mihrab-methods' certification.json gives it). */
export type CorrectionsSummary = { from: string; to: string; entries: number };
export function summarize(list: Corrections): CorrectionsSummary {
  return { from: list.from, to: list.to, entries: Object.values(list.points).reduce((n, e) => n + e.length, 0) };
}
/**
 * The list in force for an authority. Kept once summarised: the stored
 * times' cache key carries it (prayer/prayerStorage.ts), so the launch
 * sweep asked for it once a slot, and each answer was a walk of every
 * point in the list.
 */
const summaries: Partial<Record<CorrectionAuthority, CorrectionsSummary>> = {};
export function correctionsInForce(authority: CorrectionAuthority): CorrectionsSummary {
  return (summaries[authority] ??= inForce[authority]
    ? summarize(inForce[authority])
    : // The bundled list's, written at build time (scripts/build-corrections-summaries.ts),
      // so the comparison at launch does not run the list itself.
      (require('./data/correctionsSummaries.json') as Record<CorrectionAuthority, CorrectionsSummary>)[authority]);
}
/** A short key for the list in force, for what is stored under it. */
export function correctionsKey(authority: CorrectionAuthority): string {
  const s = correctionsInForce(authority);
  // The second Asr's list too, where the authority has one: a renewed one changes a Hanafi or Shafi'i reader's Asr.
  return isExtraAuthority(authority) ? `${s.to}#${s.entries}+${extraKey(authority)}` : `${s.to}#${s.entries}`;
}

/**
 * The outline of a list — its dates and that it has points — without the
 * walk of every entry: what the launch checks before a stored copy of its
 * own is put in force (`methodCurrency.ts`), the whole check following
 * after the first frame.
 */
export function hasCorrectionsOutline(x: unknown): x is Corrections {
  if (!x || typeof x !== 'object') return false;
  const c = x as Corrections;
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof c.from !== 'string' || typeof c.to !== 'string' || !date.test(c.from) || !date.test(c.to) || c.from > c.to) return false;
  return !!c.points && typeof c.points === 'object';
}

/** A list that does not have the shape of one is refused whole. */
export function isCorrections(x: unknown): x is Corrections {
  if (!hasCorrectionsOutline(x)) return false;
  const c = x as Corrections;
  const entry = /^\d{4}-\d{2}-\d{2} (fajr|sunrise|dhuhr|asr|maghrib|isha) [+-]1$/;
  return Object.entries(c.points).every(
    ([k, v]) => /^-?\d+\.\d{3},-?\d+\.\d{3}$/.test(k) && Array.isArray(v) && v.every(e => typeof e === 'string' && entry.test(e)),
  );
}

/** Put a newer list in force (one certified for this build's method; `methodCurrency.ts` decides). */
export function setCorrections(authority: CorrectionAuthority, list: Corrections): void {
  inForce[authority] = list;
  delete indexes[authority];
  delete summaries[authority];
}
/** The bundled list back in force for an authority (a stored copy that failed its check). */
export function clearCorrections(authority: CorrectionAuthority): void {
  delete inForce[authority];
  delete indexes[authority];
  delete summaries[authority];
}
/** Tests: back to the bundled lists. */
export function _resetCorrectionsForTests(): void {
  for (const a of CORRECTION_AUTHORITIES) {
    delete inForce[a];
    delete indexes[a];
    delete summaries[a];
  }
}

export const swedenCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('sweden', lat, lon, y, m, d);
/** Diyanet's places beyond Sweden: its worldwide places and Türkiye's districts. */
export const diyanetCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('diyanet', lat, lon, y, m, d);
/** IGGÖ's own list: its tables are Diyanet's method at its nine cities, and differ from Diyanet's own by a minute on a few days. */
export const iggoCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('iggo', lat, lon, y, m, d);
export const moroccoCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('morocco', lat, lon, y, m, d);
export const algeriaCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('algeria', lat, lon, y, m, d);
export const indonesiaCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('indonesia', lat, lon, y, m, d);
export const tatarstanCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('tatarstan', lat, lon, y, m, d);
/** The Central Spiritual Administration of Muslims of Russia's cities. */
export const cdumCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('cdum', lat, lon, y, m, d);
/** By a town's own point of the table (`balkanTowns.ts`). */
export const albaniaCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('albania', lat, lon, y, m, d);
export const bulgariaCorrection = (lat: number, lon: number, y: number, m: number, d: number) => correctionFor('bulgaria', lat, lon, y, m, d);

/** The dates Sweden's bundled list covers. */
export const swedenCorrectionsCoverage = (): { from: string; to: string } => {
  const l = BUNDLED.sweden();
  return { from: l.from, to: l.to };
};
