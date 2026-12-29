#!/usr/bin/env node
/**
 * Which country each listed place is in, for the suggestions under the place
 * search (src/geocoding/suggestPlaces.ts): nine Birminghams need telling
 * apart. The places are Diyanet's list, already in the app
 * (src/providers/data/diyanetPlaces.json); their countries are in
 * mihrab-methods beside it, and the countries' names in the app's languages
 * are this Node's own (CLDR).
 *
 *   node scripts/build-place-countries.ts ../mihrab-methods
 */
import fs from 'fs';
import path from 'path';
import { bigCities } from '../src/geocoding/bigCities.ts';

const ROOT = path.join(import.meta.dirname, '..');
const methods = process.argv[2];
if (!methods) {
  console.error('usage: node scripts/build-place-countries.ts <mihrab-methods>');
  process.exit(2);
}
const read = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const data = (f: string) => read(path.join(methods, 'data', 'places', f));

const countries: Record<string, { name: string; iso: string }> = data('diyanetCountries.json');
const points: Record<string, { country: string }> = { ...data('diyanetWorldPoints.json'), ...data('diyanetTurkeyPoints.json') };
const listed: [string, ...unknown[]][] = read(path.join(ROOT, 'src/providers/data/diyanetPlaces.json')).places;

/** Listed apart from Cyprus, under the same code: its places go unnamed by country rather than mislabelled. */
const UNNAMED = new Set(['1']);

const of: Record<string, number[]> = {};
for (const row of listed) {
  const id = row[0];
  // Sweden's are listed apart in the app, marked 's'.
  if (row[5] === 's') {
    (of.SE ??= []).push(Number(id));
    continue;
  }
  const c = points[id]?.country;
  if (!c || UNNAMED.has(c) || !countries[c]) continue;
  (of[countries[c].iso] ??= []).push(Number(id));
}

/** Runs of neighbouring ids, as [first, how many]: the list is in the authority's order, country by country. */
const runs = (ids: number[]) => {
  const out: number[] = [];
  for (const id of ids.sort((a, b) => a - b)) {
    const last = out.length - 2;
    if (last >= 0 && out[last]! + out[last + 1]! === id) out[last + 1]!++;
    else out.push(id, 1);
  }
  return out;
};

const languages = fs
  .readdirSync(path.join(ROOT, 'src/i18n/locales'))
  .filter(f => f.endsWith('.json'))
  .map(f => f.slice(0, -5))
  .sort();
const isos = [...new Set([...Object.keys(of), ...bigCities().flatMap(c => c.iso ?? [])])].sort();
const names = Object.fromEntries(
  languages.map(l => {
    const say = new Intl.DisplayNames([l], { type: 'region', style: 'short' });
    return [l, isos.map(iso => say.of(iso) ?? iso)];
  }),
);
const out = path.join(ROOT, 'src/geocoding/data/placeCountries.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  `${JSON.stringify({ isos, runs: isos.map(iso => runs(of[iso] ?? [])), names })}\n`,
);
console.log(`${isos.length} countries, ${Object.values(of).flat().length} of ${listed.length} places, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
