/**
 * Holds the hadith shown on the duas' cards (`src/duas/duaEntries.json`) to
 * HadeethEnc's packs.
 *
 *   node scripts/hadith/check-dua-entries.ts [build/hadith/v1]
 *
 *   1. Every entry named is served by the app (docs/hadith-policy.md): in the
 *      packs, not withheld; and it is there in English, which stands in for
 *      the languages that lack it.
 *   2. The entry holds the dua: half of its runs of three words, in the
 *      Arabic of both. Those that tell of a dua and do not write it out as
 *      the card does are named in `READ`: each was read, and is its hadith.
 *
 * What it does NOT check: that the entry is the one that says most of a dua.
 * That was a reader's choice, made 2026-12-31.
 */
import fs from 'node:fs';
import path from 'node:path';
import { HADITH_DUAS } from '../../src/duas/hadithDuas.ts';
import ENTRIES from '../../src/duas/duaEntries.json' with { type: 'json' };
import WITHHELD from '../../src/hadith/withheld.json' with { type: 'json' };

/** Told of by name, or worded a little otherwise. */
const READ = new Set([
  'morning_02_three_quls', 'evening_02_three_quls', 'afterPrayer_ayat_kursi',
  'morning_14_subhan_allah_adada_khalqih', 'asking_glory_count', 'asking_two_phrases',
  'morning_19_subhan_allah_wa_bihamdihi', 'evening_18_subhan_allah_wa_bihamdihi',
  'morning_20_astaghfirullah', 'evening_19_astaghfirullah', 'afterPrayer_astaghfirullah',
  'afterPrayer_subhanallah_33', 'sleep_takbir_tasbih_tahmid',
  'food_before', 'lavatory_02_leaving', 'people_sneezing', 'weather_new_moon', 'weather_asking_rain',
]);

const ROOT = path.join(import.meta.dirname, '..', '..');
const packs = process.argv[2] ?? path.join(ROOT, 'build', 'hadith', 'v1');
type Entry = { id: string; h: string };
const pack = (lang: string) =>
  new Map((JSON.parse(fs.readFileSync(path.join(packs, 'henc', 'all', `${lang}.json`), 'utf8')) as { entries: Entry[] }).entries.map(e => [e.id, e.h]));
const [arabic, english] = [pack('ar'), pack('en')];

/** Runs of three words: no vowels or punctuation, one form of alif. */
function runs(text: string): Set<string> {
  const words = text
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0621-\u064a]+/g, ' ')
    .trim()
    .split(' ');
  return new Set(words.slice(2).map((_, i) => words.slice(i, i + 3).join(' ')));
}

// Read as text: duas.ts imports without an extension, which Node does not follow.
const typed = fs.readFileSync(path.join(ROOT, 'src', 'duas', 'duas.ts'), 'utf8');
const duas = new Map<string, string>([
  ...[...typed.matchAll(/\n    id: '(\w+)',[\s\S]*?\n    arabic:\s*'([^']*)'/g)].map(m => [m[1]!, m[2]!] as [string, string]),
  ...HADITH_DUAS.map(d => [d.id, d.arabic] as [string, string]),
]);

const wrong: string[] = [];
for (const [id, entries] of Object.entries(ENTRIES)) {
  const dua = duas.get(id);
  if (!dua) {
    wrong.push(`${id}: no such dua`);
    continue;
  }
  const said = runs(dua);
  for (const entry of entries) {
    const text = arabic.get(entry);
    if (!text || WITHHELD.henc.includes(entry)) wrong.push(`${id}: entry ${entry} is not served`);
    else if (!english.has(entry)) wrong.push(`${id}: entry ${entry} is not there in English`);
    else if (!READ.has(id)) {
      const its = runs(text);
      const share = [...said].filter(r => its.has(r)).length / said.size;
      if (!(share >= 0.5)) wrong.push(`${id}: entry ${entry} holds ${Math.round(share * 100)} % of it`);
    }
  }
}
if (wrong.length) {
  console.error(wrong.join('\n'));
  process.exit(1);
}
console.log(`${Object.keys(ENTRIES).length} duas, each with a hadith the app serves that holds it`);
