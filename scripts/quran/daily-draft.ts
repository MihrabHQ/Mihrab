#!/usr/bin/env node
/**
 * Turns the first-pass draft (daily-draft.src.ts) into daily-draft.json, the
 * file the review document and tafsir-units.ts read (docs/daily-cards-plan.md
 * §12.4 step 4). It checks, and refuses, rather than trusting the draft:
 *
 *   • every anchor is inside its unit, the unit is one surah and ≤ MAX_UNIT;
 *   • no anchor appears twice;
 *   • the unit's Arabic and Sahih International fit the card caps;
 *   • every area is one of AREAS, every scene one of SCENES.
 *
 *   node scripts/quran/daily-draft.ts           # writes daily-draft.json
 *   node scripts/quran/daily-draft.ts --print   # also prints every unit's text, for checking the references
 */
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const MAX_UNIT = 5;
const ARABIC_WORDS = 60;
const TRANSLATION_WORDS = 90;
const AREAS = ['mercy', 'gratitude', 'patience', 'trust', 'character', 'justice', 'signs', 'remembrance', 'knowledge', 'hope'];
const SCENES = ['night', 'dawn', 'sea', 'green', 'mountains', 'fields', 'space', 'textures'];

const words = (s: { trim: () => { (): any; new(): any; split: { (arg0: RegExp): { (): any; new(): any; filter: { (arg0: BooleanConstructor): { (): any; new(): any; length: { trim: () => { (): any; new(): any; split: { (arg0: RegExp): { (): any; new(): any; filter: { (arg0: BooleanConstructor): { (): any; new(): any; length: any; }; new(): any; }; }; new(): any; }; }; }; }; new(): any; }; }; new(): any; }; }; }) => s.trim().split(/\s+/).filter(Boolean).length;
import { surahArabic as arabic } from './arabic.ts';
const require = createRequire(import.meta.url);

function main() {
  const rows = require('./daily-draft.src.ts');
  const sahih = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'quran', 'translations', 'en.sahih.json'), 'utf8'));
  const excluded = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'daily-excluded.json'), 'utf8')).ranges;
  const errors = [];
  const seen = new Set();
  const picks = [];
  for (const [s, a, from, to, area, scene, why, plain] of rows) {
    const id = `${s}:${a}`;
    const count = arabic(s).length;
    if (seen.has(id)) errors.push(`${id}: twice`);
    seen.add(id);
    if (!(from <= a && a <= to)) errors.push(`${id}: anchor outside its unit ${from}–${to}`);
    if (to > count) errors.push(`${id}: unit runs past the surah's ${count} ayat`);
    if (to - from + 1 > MAX_UNIT) errors.push(`${id}: unit of ${to - from + 1} ayat`);
    if (!AREAS.includes(area)) errors.push(`${id}: area ${area}`);
    if (scene && !SCENES.includes(scene)) errors.push(`${id}: scene ${scene}`);
    let aw: any = 0;
    let ew: any = 0;
    const en = [];
    for (let x = from; x <= Math.min(to, count); x++) {
      aw += words(arabic(s)[x - 1]);
      const t = sahih[String(s)][String(x)];
      ew += words(t);
      en.push(`(${x}) ${t}`);
    }
    const flag = excluded.find((r: any) => r.s === s && a >= r.from && a <= r.to);
    const pick: any = { s, a, unit: [from, to], area, ...(scene ? { scene } : {}), why, plain, aw, ew, ...(flag ? { flag: flag.why } : {}) };
    if (aw > ARABIC_WORDS || ew > TRANSLATION_WORDS) pick.tooLong = true;
    picks.push(pick);
    if (process.argv.includes('--print')) console.log(`\n${id} [${from}-${to}] ${area} aw=${aw} ew=${ew}${pick.tooLong ? ' TOO LONG' : ''}${flag ? ' FLAG' : ''}\n  ${en.join('\n  ')}`);
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  const out = {
    note: 'The FIRST PASS: a draft for Hassan, never a decision. Written by scripts/quran/daily-draft.ts from daily-draft.src.ts. Move what passes into daily-picks.json.',
    count: picks.length,
    tooLong: picks.filter((p) => p.tooLong).length,
    picks,
  };
  fs.writeFileSync(path.join(import.meta.dirname, 'daily-draft.json'), `${JSON.stringify(out, null, 1)}\n`);
  const by: any = {};
  for (const p of picks) by[p.area] = (by[p.area] ?? 0) + 1;
  console.error(`\n${picks.length} proposals (${out.tooLong} over the caps); by area: ${JSON.stringify(by)}`);
}

main();
