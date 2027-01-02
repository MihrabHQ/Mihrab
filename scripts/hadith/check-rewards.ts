/**
 * Holds the rewards a log brings up (`src/moments/rewards.ts`) to their
 * hadith, and to the rule at the top of docs/hadith-policy.md.
 *
 *   node scripts/hadith/build-packs.ts      (once; writes build/hadith)
 *   node scripts/hadith/check-rewards.ts [build/hadith/v1]
 *
 *   1. The hadith each is cut from is one the app serves: it is in the packs,
 *      and only what passes the rule is.
 *   2. Each Arabic text stands in it, letter for letter; where it has `…`,
 *      the parts on both sides of it do, in that order.
 *
 *   3. The hadith its source opens (`hadith`) is one the app serves, and says it.
 *
 * What it does NOT check: the vowels, the numbers in `source`, and the
 * meanings.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REWARDS, type RewardId } from '../../src/moments/rewards.ts';

/** Where each is cut from: HadeethEnc's number, or a book's and the hadith's number in the packs. */
const FROM: Record<RewardId, string> = {
  river: '4968', expiate: '3591', onTime: '3365', prostrate: '3732', fard: '6337', fajrProtected: '6269',
  twoCool: '4198', noFire: 'muslim:1003', angels: '65392', friday: '5433', asrTwice: 'muslim:1372', degrees27: '3441',
  mosque: '5436', steps: 'muslim:1070', halfNight: '65734', wholeNight: 'abudawud:468', crawl: '3366', twelve: '65715',
  twelveWhich: 'tirmidhi:380', nawafil: '6337', account: 'ibnmajah:1416', fajrSunnah: '66400', dhuhrSunnah: '11251',
  dhuhrGates: 'tirmidhi:440', duhaJoints: 'muslim:1181', duhaAwwabin: '11283', threeCounsel: '4538', witrLoved: '10416',
  nightBest: '11261', nightNear: '3236', nightDescends: '10412', nightHour: '3625', tenVerses: '65256', fastMine: '3546',
  fastJoys: '3546', rayyan: '3738', fastDay: '4436', ramadan: '4196', mondayThursday: '5908', threeDays: '6017',
  arafah: '65874', ashura: '65874', shawwal: '65523', muharram: '11261', forgot: '65088',
};

const packs = process.argv[2] ?? path.join(import.meta.dirname, '../../build/hadith/v1');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(packs, file), 'utf8'));

/** Letters only, as check-duas.ts has it. */
const letters = (text: string) =>
  text
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ﷺ/g, '')
    .replace(/[^\u0621-\u064a]/g, '')
    .replaceAll('صلىاللهعليهوسلم', '');

/** A book's hadith: its number in its edition first. */
type Row = [number | null, string, ...unknown[]];
const books = new Map<string, Map<number, string>>();
function bookText(book: string, at: number): string | undefined {
  let rows = books.get(book);
  if (!rows) {
    rows = new Map((read(`books/${book}.json`).hadiths as Row[]).flatMap(([n, text]) => (n == null ? [] : [[n, text] as const])));
    books.set(book, rows);
  }
  return rows.get(at);
}
const all = read('henc/all/ar.json');
const encyclopedia = new Map<string, string>(
  ((Array.isArray(all) ? all : (all.entries ?? all.hadiths)) as { id: string; h: string }[]).map(e => [String(e.id), e.h]),
);

const wrong: string[] = [];
for (const [id, reward] of Object.entries(REWARDS)) {
  const from = FROM[id as RewardId];
  const [book, row] = from.split(':');
  const text = row ? bookText(book!, Number(row)) : encyclopedia.get(from);
  if (text == null) {
    wrong.push(`${id}: ${from} is not among the hadith the app serves`);
    continue;
  }
  const whole = letters(text);
  let at = 0;
  for (const part of reward.arabic.split('…').map(letters)) {
    const found = whole.indexOf(part, at);
    if (found < 0) {
      wrong.push(`${id}: not in ${from} as written`);
      break;
    }
    at = found + part.length;
  }
}
// The row its source opens is that hadith (an id counts from 0, the packs from 1).
/** Worded otherwise in the book than in HadeethEnc, which the text is cut from: read side by side by hand. */
const READ_BY_HAND: ReadonlySet<string> = new Set(['nightHour']);
for (const [id, reward] of Object.entries(REWARDS)) {
  const [, book, place] = reward.hadith.split(':');
  const text = bookText(book!, Number(place) + 1);
  if (text == null) wrong.push(`${id}: it opens ${reward.hadith}, which the app does not serve`);
  else if (!READ_BY_HAND.has(id)) {
    const whole = letters(text);
    let at = 0;
    for (const part of reward.arabic.split('…').map(letters)) {
      const found = whole.indexOf(part, at);
      if (found < 0) {
        wrong.push(`${id}: it opens ${reward.hadith}, which does not say it`);
        break;
      }
      at = found + part.length;
    }
  }
}
if (wrong.length) {
  console.error(wrong.join('\n'));
  process.exit(1);
}
console.log(`${Object.keys(REWARDS).length} rewards stand in hadith the app serves`);
