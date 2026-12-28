/**
 * Holds the duas to their hadith, and to the rule for duas
 * (docs/hadith-policy.md, §5).
 *
 *   node scripts/hadith/build-packs.ts      (once; fills .cache)
 *   node scripts/hadith/check-duas.ts [scripts/hadith/.cache]
 *
 *   1. Every text quoted from hadith (`src/duas/hadithDuas.ts`) stands,
 *      letter for letter, in one hadith of the collection its `source` names
 *      (Open-Hadith-Data, the text the app's books are made from).
 *   2. Every dua that cites a numbered hadith of the four Sunan or the Muwaṭṭaʾ, and
 *      nothing of al-Bukhārī or Muslim, has one that a grader calls ṣaḥīḥ or
 *      ḥasan; and where another calls it weak, its `source` says so.
 *
 *   3. Every hadith a card opens (`src/duas/duaHadith.json`) is a row of the
 *      collection the card names and, for the duas of 1, holds the text.
 *
 * What it does NOT check: al-Bukhārī's and Muslim's numbers, the vowels,
 * the English, and the pronunciation.
 */
import fs from 'node:fs';
import path from 'node:path';
import { HADITH_DUAS } from '../../src/duas/hadithDuas.ts';
import { bookGradeVerdict } from './book-grades.ts';
import LINKS from '../../src/duas/duaHadith.json' with { type: 'json' };

const BOOKS: [RegExp, string][] = [
  [/^Sahih al-Bukhari /, 'bukhari'],
  [/^Sahih Muslim /, 'muslim'],
  [/^Sunan Abi Dawud /, 'abudawud'],
  [/^Jami at-Tirmidhi /, 'tirmidhi'],
  [/^Sunan an-Nasai /, 'nasai'],
  [/^Sunan Ibn Majah /, 'ibnmajah'],
  [/^Muwatta Malik /, 'malik'],
];
const GRADED: [RegExp, string][] = [
  [/Abi Dawud (\d+)(?!\/|\d)/, 'abudawud'],
  [/Tirmidhi (\d+)(?!\/|\d)/, 'tirmidhi'],
  [/Nasai (\d+)(?!\/|\d)/, 'nasai'],
  [/Ibn Majah (\d+)(?!\/|\d)/, 'ibnmajah'],
  [/Muwatta Malik (\d+)(?!\/|\d)/, 'malik'],
];
/** Said in turns in their hadith, with a narrator's words between. */
const IN_TURNS = new Set(['people_sneezing', 'travel_farewell_taqwa']);

/** What was done is what the hadith tells: the words are not written out in it. */
const TOLD = new Set(['hajj_black_stone', 'hajj_stoning']);

const cache = process.argv[2] ?? path.join(import.meta.dirname, '.cache');
const wrong: string[] = [];

/** Letters only: no vowels, punctuation or spaces, one form of alif. */
const letters = (text: string) =>
  text
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ﷺ/g, '')
    .replace(/[^\u0621-\u064a]/g, '')
    .replaceAll('صلىاللهعليهوسلم', '');

/** The hadith of a book: the second field of each record of its file. */
function hadithOf(book: string): string[] {
  const text = fs.readFileSync(path.join(cache, `ohd-${book}.csv`), 'utf8');
  const rows: string[] = [];
  let field = 0;
  let from = 0;
  let quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === ',' || c === '\n' || c === undefined)) {
      if (field === 1) rows.push(letters(text.slice(from, i)));
      field = c === ',' ? field + 1 : 0;
      from = i + 1;
    }
  }
  return rows;
}
const texts = new Map<string, string[]>();
for (const dua of HADITH_DUAS) {
  const book = BOOKS.find(([name]) => name.test(dua.source))?.[1];
  if (!book) {
    wrong.push(`${dua.id}: "${dua.source}" names no collection the app carries`);
    continue;
  }
  if (!texts.has(book)) texts.set(book, hadithOf(book));
  const said = (IN_TURNS.has(dua.id) ? dua.arabic.split(/[·،]/) : [dua.arabic]).map(letters);
  if (!texts.get(book)!.some(row => said.every(s => row.includes(s)))) {
    wrong.push(`${dua.id}: not found in ${book}`);
  }
}

const quoted = new Map(HADITH_DUAS.map(d => [d.id, d]));
for (const [id, link] of Object.entries(LINKS)) {
  const [, book, place] = link.split(':');
  if (!texts.has(book)) texts.set(book, hadithOf(book));
  const row = texts.get(book)![Number(place)];
  const dua = quoted.get(id);
  if (!row) wrong.push(`${id}: opens ${link}, which is not there`);
  else if (dua && !TOLD.has(id)) {
    const said = (IN_TURNS.has(id) ? dua.arabic.split(/[·،]/) : [dua.arabic]).map(letters);
    if (!BOOKS.some(([name, b]) => b === book && name.test(dua.source))) wrong.push(`${id}: opens ${link}, and cites "${dua.source}"`);
    if (!said.every(s => row.includes(s))) wrong.push(`${id}: opens ${link}, which does not hold its text`);
  }
}

type Graded = { hadithnumber: number; grades?: { name: string; grade: string }[] };
const editions = new Map<string, Map<number, string[]>>();
function verdictsOf(book: string, number: number): string[] {
  let edition = editions.get(book);
  if (!edition) {
    const file = path.join(cache, `hadith-api-ara-${book}.json`);
    const { hadiths } = JSON.parse(fs.readFileSync(file, 'utf8')) as { hadiths: Graded[] };
    edition = new Map(
      hadiths.map(h => [h.hadithnumber, (h.grades ?? []).map(g => String(bookGradeVerdict(g.grade)))]),
    );
    editions.set(book, edition);
  }
  return edition.get(number) ?? [];
}
// Read as text: duas.ts imports without an extension, which Node does not follow.
const cards = ['duas.ts', 'hadithDuas.ts'].flatMap(file => {
  const code = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'src', 'duas', file), 'utf8');
  return [...code.matchAll(/\n    id: '(\w+)',[\s\S]*?\n    source:\s*'((?:[^'\\]|\\.)*)'/g)].map(m => ({ id: m[1], source: m[2] }));
});
let graded = 0;
for (const { id, source } of cards) {
  if (/Bukhari|Sahih Muslim/.test(source)) continue;
  const cited = GRADED.flatMap(([name, book]) => {
    const m = name.exec(source);
    return m ? [verdictsOf(book, Number(m[1]))] : [];
  });
  if (!cited.length) continue;
  graded++;
  const sound = cited.filter(v => v.includes('sound'));
  if (!sound.length) wrong.push(`${id}: no grader calls "${source}" sound`);
  else if (sound.every(v => v.includes('weak')) && !/(weak|fabricated) by/.test(source)) {
    wrong.push(`${id}: graders disagree on "${source}", and the card does not say so`);
  }
}

if (wrong.length) {
  console.error(wrong.join('\n'));
  process.exit(1);
}
console.log(
  `${HADITH_DUAS.length} duas, each found in the collection it names; ${graded} held to a grade; ${Object.keys(LINKS).length} open their hadith`,
);
