/**
 * Singapore — the Majlis Ugama Islam Singapura (MUIS) timetable, from the
 * government's open-data portal: one table for the whole country, under
 * the Singapore Open Data Licence (free for personal and commercial use).
 *
 *   https://data.gov.sg/datasets/d_a6a206cba471fe04b62dd886ef5eaf22/view
 *
 * The CSV runs from 2024 and is extended a year at a time. Older years
 * print the afternoon times on a 12-hour clock ("01:10" for Zohor) and
 * 2026 on a 24-hour one; both are read.
 *
 *   npx tsx tools/national-tables/muis.ts
 */
import { BuildError, changedPlaces, emitOutput, minutesOf, writeTable, type DayMinutes, type PlaceTable } from './write';

const DATASET = 'd_a6a206cba471fe04b62dd886ef5eaf22';
/**
 * MUIS puts a new year out as a dataset of its own in November or December
 * and adds it to the consolidated one later: on 1 January 2027 that still
 * ended on 31 December 2026, and 2027's own had been up since 11 December.
 * It is in no collection and the portal's API has no search, so each is named
 * here: "Muslim Prayer Timetable <year>" on data.gov.sg. The job turns red
 * from 15 December until the next one is (`missingYear`).
 */
const YEARS: Record<string, string> = {
  2027: 'd_834d4037a006fcf90d5793012bf67ba9',
};
const api = (dataset: string) => `https://api-open.data.gov.sg/v1/public/api/datasets/${dataset}/poll-download`;
const UA = 'Mihrab dataset builder (+https://github.com/MihrabHQ/Mihrab; mihrab@elghamri.se)';
/** The site lists no Imsak; the mosques take ten minutes before Subuh. */
const IMSAK_BEFORE_FAJR = 10;

export const SINGAPORE = { id: 1, name: 'Singapore', nameEn: 'Singapore', lat: 1.3521, lon: 103.8198 };

/** "01:10" in a column that is always afternoon means 13:10. */
function pm(hhmm: string): number {
  const m = minutesOf(hhmm);
  return m < 12 * 60 ? m + 12 * 60 : m;
}

export function parseMuisCsv(csv: string): Record<string, DayMinutes> {
  const lines = csv.split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(',').map(s => s.trim());
  const col = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new BuildError(`column ${name} missing (${head.join(', ')})`);
    return i;
  };
  const c = { date: col('Date'), subuh: col('Subuh'), syuruk: col('Syuruk'), zohor: col('Zohor'), asar: col('Asar'), maghrib: col('Maghrib'), isyak: col('Isyak') };
  const days: Record<string, DayMinutes> = {};
  for (const line of lines.slice(1)) {
    const f = line.split(',');
    const date = f[c.date]?.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) continue;
    const fajr = minutesOf(f[c.subuh]);
    days[date] = [fajr - IMSAK_BEFORE_FAJR, fajr, minutesOf(f[c.syuruk]), pm(f[c.zohor]), pm(f[c.asar]), pm(f[c.maghrib]), pm(f[c.isyak])];
  }
  return days;
}

/** A dataset's CSV, by the portal's download link. */
async function csvOf(dataset: string): Promise<Record<string, DayMinutes>> {
  const poll = (await (await fetch(api(dataset), { headers: { 'User-Agent': UA } })).json()) as { data?: { url?: string; status?: string } };
  const url = poll.data?.url;
  if (!url) throw new BuildError(`${dataset}: no download url (${JSON.stringify(poll).slice(0, 200)})`);
  const days = parseMuisCsv(await (await fetch(url, { headers: { 'User-Agent': UA } })).text());
  if (Object.keys(days).length < 300) throw new BuildError(`${dataset}: only ${Object.keys(days).length} days in the CSV`);
  return days;
}

/** The year whose file is due and not had: from 15 December the next one, or null. */
export function missingYear(days: Record<string, DayMinutes>, today: string): number | null {
  const next = Number(today.slice(0, 4)) + 1;
  return today.slice(5) >= '12-15' && !days[`${next}-01-01`] ? next : null;
}

async function main(): Promise<number> {
  const today = process.env.TABLE_TODAY ?? new Date().toISOString().slice(0, 10);
  const days = await csvOf(DATASET);
  // A year's own file where the consolidated one has not been extended to it.
  for (const [year, dataset] of Object.entries(YEARS)) {
    if (Number(year) < Number(today.slice(0, 4))) continue;
    for (const [d, t] of Object.entries(await csvOf(dataset))) {
      if (!d.startsWith(year)) throw new BuildError(`${dataset}: ${d} in the file of ${year}`);
      days[d] ??= t;
    }
  }
  const places: PlaceTable[] = [{ ...SINGAPORE, days }];
  const changes = changedPlaces(places, 'singapore');
  writeTable(places, {
    id: 'muis',
    folder: 'singapore',
    seedFile: 'src/providers/data/muisSeed.json',
    placesFile: 'src/providers/data/muisPlaces.json',
    timezone: 'Asia/Singapore',
    source: `https://data.gov.sg/datasets/${DATASET}/view`,
    warnDays: 45,
    keepPastDays: 7,
    today,
  });
  if (changes.length) console.log(`changed against the previous build:\n  ${changes.join('\n  ')}`);
  emitOutput('changed_places', String(changes.length));
  const missing = missingYear(days, today);
  if (missing) {
    // What there is has been written; the run is red so that somebody looks.
    console.error(`::error title=Singapore ${missing}::no times for ${missing} yet. Look for "Muslim Prayer Timetable ${missing}" on data.gov.sg and add its id to YEARS in tools/national-tables/muis.ts`);
    return 3;
  }
  return 0;
}

if (require.main === module) {
  main()
    .then(c => process.exit(c))
    .catch(e => {
      console.error(e instanceof BuildError ? `refused: ${e.message}` : e);
      process.exit(3);
    });
}
