/**
 * Every listed place of every authority on every certified day, for the native
 * copies to be held to (README.md beside this).
 *
 *   npx tsx contract-tests/native-methods/all-days.mts <mihrab-methods> <folder> [authority …]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [tree, out, ...only] = process.argv.slice(2);
const lib = await import(pathToFileURL(path.resolve(tree, 'src/index.ts')).href);
fs.mkdirSync(out, { recursive: true });
const DAY = 86_400_000;
const NONE = -32768;
const FIELDS = ['id', 'lat', 'lon', 'tz', 'ishaDeg', 'clock', 'prayerPoints', 'dipDeg', 'dipMaghribDeg', 'fajrMinutes', 'prayerMinutes', 'highland', 'twilightDip', 'afternoon', 'temkin', 'dipDegEarlier', 'dipDegUntil', 'dipDegFrom'];
const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

for (const a of lib.AUTHORITIES) {
  if (only.length && !only.includes(a)) continue;
  if (!fs.existsSync(path.join(import.meta.dirname, `../../src/providers/data/${a}Corrections.json`))) continue;
  const { certifiedFrom: from, certifiedUntil } = lib.timesFor(lib.placesOf(a)[0], '2026-06-01');
  // A table printed again every year is certified for good: two years of it.
  const start = Date.parse(from);
  const end = certifiedUntil ? Date.parse(certifiedUntil) : start + 730 * DAY;
  const days = Math.round((end - start) / DAY) + 1;
  const places = lib.placesOf(a);
  const bytes = new Int16Array(places.length * days * 7);
  let i = 0;
  for (const p of places) {
    for (let d = 0; d < days; d++) {
      const at = start + d * DAY;
      const t = lib.timesFor(p, new Date(at).toISOString().slice(0, 10));
      bytes[i++] = t.times ? t.clock.offsetMinutes : NONE;
      for (const k of PRAYERS) bytes[i++] = t.times ? Math.round((t.times[k].instant.getTime() - at) / 60_000) : NONE;
    }
  }
  fs.writeFileSync(path.join(out, `${a}.bin`), Buffer.from(bytes.buffer));
  fs.writeFileSync(path.join(out, `${a}.json`), JSON.stringify({ from, days, places: places.map((p: Record<string, unknown>) => Object.fromEntries(FIELDS.filter(k => p[k] !== undefined).map(k => [k, p[k]]))) }));
  console.log(`${a}: ${places.length} places, ${days} days from ${from}`);
}
