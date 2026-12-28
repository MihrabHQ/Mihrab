/**
 * Holds the duas quoted from hadith (`src/duas/hadithDuas.ts`) to the
 * hadith the app serves: every text must stand, letter for letter, in one
 * hadith of the collection its `source` names. A pack holds only what
 * passes docs/hadith-policy.md, so a dua found here has passed it too.
 *
 *   node scripts/hadith/build-packs.ts      (once; writes build/hadith)
 *   node scripts/hadith/check-duas.ts [build/hadith/v1/books]
 *
 * What it does NOT check: the hadith's number (the packs count their own
 * rows), the vowels, the English, and the pronunciation.
 */
import fs from 'node:fs';
import path from 'node:path';
import { HADITH_DUAS } from '../../src/duas/hadithDuas.ts';

const BOOKS: Record<string, string> = {
  'Sahih al-Bukhari': 'bukhari',
  'Sahih Muslim': 'muslim',
  'Sunan Abi Dawud': 'abudawud',
  'Jami at-Tirmidhi': 'tirmidhi',
  'Sunan an-Nasai': 'nasai',
  'Sunan Ibn Majah': 'ibnmajah',
};
const dir = process.argv[2] ?? path.join(import.meta.dirname, '..', '..', 'build', 'hadith', 'v1', 'books');

/** Letters only: no vowels, punctuation or spaces, one form of alif. */
const letters = (text: string) =>
  text
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/صلى الله عليه وسلم|ﷺ/g, '')
    .replace(/[^\u0621-\u064a]/g, '');

/** Said in turns in their hadith, with a narrator's words between. */
const IN_TURNS = new Set(['people_sneezing', 'travel_farewell_taqwa']);

const packs = new Map<string, string[]>();
const rowsOf = (book: string) => {
  let rows = packs.get(book);
  if (!rows) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, `${book}.json`), 'utf8')) as {
      hadiths: [number, string, ...unknown[]][];
    };
    rows = pack.hadiths.map(h => letters(h[1]));
    packs.set(book, rows);
  }
  return rows;
};

const wrong: string[] = [];
for (const dua of HADITH_DUAS) {
  const name = Object.keys(BOOKS).find(b => dua.source.startsWith(`${b} `));
  if (!name) {
    wrong.push(`${dua.id}: "${dua.source}" names no collection the app serves`);
    continue;
  }
  const said = (IN_TURNS.has(dua.id) ? dua.arabic.split(/[·،]/) : [dua.arabic]).map(letters);
  if (!rowsOf(BOOKS[name]).some(row => said.every(s => row.includes(s)))) {
    wrong.push(`${dua.id}: not found in ${name}`);
  }
}
if (wrong.length) {
  console.error(wrong.join('\n'));
  process.exit(1);
}
console.log(`${HADITH_DUAS.length} duas, each found in the collection it names`);
