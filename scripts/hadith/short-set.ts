#!/usr/bin/env node
/**
 * The set "Short hadith to memorise": the forty shortest hadith of
 * "Agreed upon" (`agreed-list.ts` → src/hadith/agreed.json) — what
 * al-Bukhārī and Muslim both report, graded ṣaḥīḥ, in HadeethEnc's words.
 *
 *   node scripts/hadith/short-set.ts           # prints the forty
 *   node scripts/hadith/short-set.ts --write   # and writes the set's ids into src/hadith/sets.json
 *
 * Chosen by length and by nothing else: no hadith is weighed against
 * another here. Length is the Arabic entry's words of substance (the
 * measure `build-compilation.ts` counts by: no blessings, no "عن … قال"),
 * a hadith needs FLOOR of them to be a saying and not a fragment, and one
 * filed twice is taken once. Shortest first; equal lengths in the order
 * the agreed-upon list has them.
 *
 * Only a hadith the English pack has: English is what every other language
 * falls back to, so a hadith it lacks is one the set cannot show in most of
 * them. Drawn from the Arabic alone, eleven of the forty were missing in
 * English and the set said "Forty" over 29 (emulators, 2026-11-26).
 *
 * Reads the Arabic and English packs in build/hadith/v1 (scripts/hadith/build-packs.ts).
 */

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { words } from './build-compilation.ts';
const require = createRequire(import.meta.url);

const ROOT = path.join(import.meta.dirname, '..', '..');
const SETS_FILE = path.join(ROOT, 'src', 'hadith', 'sets.json');
const SET_ID = 'short';
const HOW_MANY = 40;
const FLOOR = 5;
const CHOSEN_BY = 'rule: the forty shortest of Agreed upon (scripts/hadith/short-set.ts)';

const agreed = require(path.join(ROOT, 'src', 'hadith', 'agreed.json'));
const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'hadith', 'v1', 'henc', 'all', 'ar.json'), 'utf8'));
const byId = new Map(pack.entries.map((e: { id: any; }) => [String(e.id), e]));
const english = new Set(
  JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'hadith', 'v1', 'henc', 'all', 'en.json'), 'utf8')).entries.map((e: { id: any; }) => String(e.id)),
);
const list = (agreed.ids ?? agreed).map(String);

const seen = new Set();
const sized: { id: any; at: any; n: any; title: any; }[] = [];
list.forEach((id: unknown, at: any) => {
  const e: any = byId.get(id);
  if (!e || !english.has(id)) return;
  const w = words(e.h);
  const key = w.join(' ');
  if (w.length < FLOOR || seen.has(key)) return;
  seen.add(key);
  sized.push({ id, at, n: w.length, title: e.t });
});
const chosen = sized.sort((a, b) => a.n - b.n || a.at - b.at).slice(0, HOW_MANY);
for (const c of chosen) console.log(`${String(c.n).padStart(3)}  ${c.id.padEnd(6)} ${c.title}`);
console.log(`${chosen.length} of ${sized.length} agreed-upon hadith, ${chosen[0].n}–${chosen[chosen.length - 1].n} words of substance each`);

if (process.argv.includes('--write')) {
  // The file is a set a line, as `draft-sets.ts` writes it: this line is put in, or put back, and no other is touched.
  const line = `    {"id": "${SET_ID}", "level": "starting", "ids": ${JSON.stringify(chosen.map(c => c.id)).replace(/,/g, ', ')}, "chosenBy": ${JSON.stringify(CHOSEN_BY)}},`;
  const lines = fs.readFileSync(SETS_FILE, 'utf8').split('\n');
  const mine = lines.findIndex(l => l.includes(`"id": "${SET_ID}"`));
  if (mine >= 0) lines[mine] = line;
  // After the sets a beginner is given, before the next level's.
  else lines.splice(lines.findIndex(l => /"level": "(?!starting)/.test(l)), 0, line);
  fs.writeFileSync(SETS_FILE, lines.join('\n'));
  console.log(`wrote ${path.relative(ROOT, SETS_FILE)}`);
}
