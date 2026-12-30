/**
 * How a search matches ("Find in Mihrab", and the surahs on the Quran page): what somebody typed, against what things are
 * called, what they do and what people say for them, in every language of
 * the app at once.
 *
 * A word of the query fits a word of a thing, best first, when it is
 *   the same;  its beginning ("notif");  the same but for its ending;
 *   the same by sound ("yaseen", "Yâsîn", "Йа Син": `soundOf`);
 *   a word that means the same (`sameMeaning.ts`);  a part of it (a
 *   compound: "tider" in "bönetider");  or a slip of the finger away.
 * A slip is looked for only where nothing better was found, so a word spelt
 * right is never taken for another.
 *
 * Not every word has to fit: "count beads after the prayer" is a
 * description, and one odd word in it must not empty the page. A thing's
 * score is how much of the query it answers, a rare word counting for more
 * than one that is everywhere, and a name for more than a description.
 */
import { foldForFind } from '../utils/foldForSearch';
import { SAME_MEANING, STOP_WORDS } from './sameMeaning';

const HAN = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const ARABIC = /[\u0600-\u06FF]/;

/** The words of a folded text. Chinese is written without spaces: there, every two characters together. */
export function wordsOf(folded: string): string[] {
  const out: string[] = [];
  for (const w of folded.split(' ')) {
    if (!w) continue;
    if (!HAN.test(w)) out.push(w);
    else if (w.length < 3) out.push(w);
    else for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2));
  }
  return out;
}

const CYRILLIC: Readonly<Record<string, string>> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 's', ч: 's', ш: 's', щ: 's', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia',
};

/** An Arabic word without its article, and what is written onto that. */
const bareArabic = (word: string) => word.replace(/^(?:وال|بال|كال|فال|لل|ال)(?=...)/, '');

/**
 * One spelling for the many a word has in Latin letters (Baqarah, Bakara,
 * Baqara; Yaseen, Yasin), a Russian one among them; for Arabic script, the
 * word without its article and its commonest endings. Empty where the
 * script has no such key here.
 */
export function soundOf(word: string): string {
  if (ARABIC.test(word)) {
    const bare = bareArabic(word);
    const stem = bare.replace(/(?:ات|ون|ين|ان|ها|ه|ي)$/, '');
    // Of a short word the ending is a letter of its own: قبلة is not قبل.
    return stem.length >= 4 ? stem : bare;
  }
  const latin = word.replace(/[а-я]/g, c => CYRILLIC[c] ?? c);
  if (!/^[a-z]{3,}$/.test(latin)) return '';
  return latin
    .replace(/ee/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/sch|sh|ch/g, 's')
    .replace(/([kgdt])h/g, (_, c: string) => (c === 'k' ? 'h' : c))
    .replace(/[qc]/g, 'k')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/o/g, 'u')
    .replace(/(.)\1+/g, '$1')
    .replace(/([aeiu])h$/, '$1');
}

/** Edits between two words (a letter more, less, other, or two swapped), or more than `most`. */
export function slips(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min((last[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (last[j - 1] ?? 0) + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, (before[j - 2] ?? 0) + 1);
      row.push(v);
      if (v < least) least = v;
    }
    if (least > most) return most + 1;
    before = last;
    last = row;
  }
  return last[b.length] ?? most + 1;
}

const slipsAllowed = (length: number) => (length >= 8 ? 2 : length >= 4 ? 1 : 0);

/** What is known of a thing: a text (or how to get a long one, asked in its turn), and how much a word found in it says (1: its name). */
export type FindText = { text: string | (() => string); weight: number; /** Folded already (`findWords.json` is). */ folded?: boolean };

type Posting = Map<number, number>;
export type FindSearch = {
  size: number;
  words: string[];
  sounds: string[];
  posts: Posting[];
  /** The strongest text each word is in. */
  strength: number[];
  /** The words of names by their first letter: where a slip is looked for. */
  byLetter: Map<string, number[]>;
  /** Each group of `SAME_MEANING` → the things it is said of. */
  meanings: Posting[];
};

type Term = { group: number; words: string[]; text: string };
/** The terms of `SAME_MEANING` by their first word, and the Chinese ones, which are looked for inside. */
let terms: { byFirst: Map<string, Term[]>; han: Term[] } | null = null;
function allTerms() {
  if (terms) return terms;
  terms = { byFirst: new Map(), han: [] };
  SAME_MEANING.forEach((line, group) => {
    for (const said of line.split(',')) {
      const text = foldForFind(said);
      const words = text.split(' ').map(bareArabic);
      const first = words[0];
      if (!first) continue;
      if (HAN.test(text)) (terms as NonNullable<typeof terms>).han.push({ group, words: wordsOf(text), text });
      else {
        const at = (terms as NonNullable<typeof terms>).byFirst;
        const list = at.get(first);
        if (list) list.push({ group, words, text });
        else at.set(first, [{ group, words, text }]);
      }
    }
  });
  return terms;
}

/** The terms of a meaning that a folded text uses. */
function meaningsIn(folded: string): Term[] {
  const out: Term[] = [];
  const { byFirst, han } = allTerms();
  if (HAN.test(folded)) for (const term of han) if (folded.includes(term.text)) out.push(term);
  const words = folded.split(' ').map(bareArabic);
  words.forEach((w, at) => {
    for (const term of byFirst.get(w) ?? []) if (term.words.every((x, k) => words[at + k] === x)) out.push(term);
  });
  return out;
}

/**
 * The search, made a piece at a time: every `next()` takes one thing in, and
 * the last gives the search. Several thousand words in a dozen languages are
 * half a second of a phone's time, which nobody should have to wait out
 * (`buildSoon`).
 */
function* making(things: ReadonlyArray<readonly FindText[]>): Generator<undefined, FindSearch> {
  const at = new Map<string, number>();
  const s: FindSearch = { size: things.length, words: [], sounds: [], posts: [], strength: [], meanings: SAME_MEANING.map(() => new Map()), byLetter: new Map() };
  const put = (post: Posting, thing: number, weight: number) => {
    if ((post.get(thing) ?? 0) < weight) post.set(thing, weight);
  };
  for (let thing = 0; thing < things.length; thing++) {
    for (const { text: said, weight, folded: done } of things[thing] as readonly FindText[]) {
      const text = typeof said === 'string' ? said : said();
      const folded = done ? text : foldForFind(text);
      if (!folded) continue;
      for (const w of wordsOf(folded)) {
        let i = at.get(w);
        if (i === undefined) {
          i = s.words.length;
          at.set(w, i);
          s.words.push(w);
          s.sounds.push('');
          s.posts.push(new Map());
          s.strength.push(0);
        }
        put(s.posts[i] as Posting, thing, weight);
        if ((s.strength[i] ?? 0) < weight) s.strength[i] = weight;
      }
      // What a thing is called says what it is; what is said about it, less so.
      if (weight >= 0.5) for (const m of meaningsIn(folded)) put(s.meanings[m.group] as Posting, thing, weight);
    }
    yield;
  }
  // By sound and by a slip, names alone: in long descriptions something always comes near.
  for (let i = 0; i < s.words.length; i++) {
    if (i % 100 === 99) yield;
    const w = s.words[i] as string;
    if ((s.strength[i] ?? 0) < 0.5 || w.length < 3) continue;
    s.sounds[i] = soundOf(w);
    const list = s.byLetter.get(w[0] as string);
    if (list) list.push(i);
    else s.byLetter.set(w[0] as string, [i]);
  }
  return s;
}

/** The whole search at once: for a short list, and where nothing is on screen. */
export function buildFindSearch(things: ReadonlyArray<readonly FindText[]>): FindSearch {
  const work = making(things);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** The search in slices of a few milliseconds, with the screen drawn and touches heard between them. */
export function buildSoon(things: ReadonlyArray<readonly FindText[]>, done: (search: FindSearch) => void, slice = 6): { cancel: () => void } {
  const work = making(things);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = () => {
    const until = Date.now() + slice;
    do {
      const step = work.next();
      if (step.done) return done(step.value);
    } while (Date.now() < until);
    timer = setTimeout(go, 0);
    return undefined;
  };
  timer = setTimeout(go, 0);
  return { cancel: () => clearTimeout(timer) };
}

const SOUND = 0.85;
const MEANING = 0.8;
const PART = 0.55;

/** The words of the index that `word` fits, and how well. */
function fits(s: FindSearch, word: string, typing: boolean): Map<number, number> {
  const out = new Map<number, number>();
  const n = word.length;
  const digits = /^\d+$/.test(word);
  const sound = digits ? '' : soundOf(word);
  const han = HAN.test(word);
  let named = false;
  s.words.forEach((v, i) => {
    let q = 0;
    if (v === word) q = 1;
    else if (digits) q = 0;
    else if (v.startsWith(word) && (n > 1 || (s.strength[i] ?? 0) >= 1)) q = n > 2 || typing ? 0.7 + 0.25 * (n / v.length) : 0;
    else if (n >= 4 && v.length >= 4 && word.startsWith(v)) q = n - v.length <= 3 ? 0.75 : v.length >= 5 ? 0.5 : 0;
    else if (sound.length >= 3 && sound === s.sounds[i]) q = SOUND;
    else if ((n >= 4 || han) && v.includes(word)) q = PART;
    if (q > 0) out.set(i, q);
    if (q === 1 && (s.strength[i] ?? 0) >= 0.9) named = true;
  });
  // The word is a name here: what only sounds like it, or is a part of it or has it as one, is likely something else.
  if (named) {
    for (const [i, q] of out) {
      const v = s.words[i] as string;
      if (q < 1 && !v.startsWith(word) && !(word.startsWith(v) && n - v.length === 1)) out.set(i, q / 2);
    }
  }
  if (out.size > 0 || digits || han) return out;
  const allowed = slipsAllowed(n);
  if (allowed === 0) return out;
  // The first letter is seldom the wrong one, and holding to it keeps "zebra" from being anything.
  for (const i of s.byLetter.get(word[0] as string) ?? []) {
    const v = s.words[i] as string;
    let k = slips(word, v, allowed);
    // Still being typed: the beginning of a longer word, with a slip in it.
    if (k > allowed && typing && v.length > n + allowed && n >= 5) k = slips(word, v.slice(0, n), 1) + (allowed === 1 ? 0 : 1);
    if (k <= allowed) out.set(i, k === 1 ? 0.7 : 0.5);
  }
  return out;
}

/** What each thing answers of the query, 0 to 1; only those that answer enough of it. */
export function searchThings(s: FindSearch, query: string): Map<number, number> {
  const folded = foldForFind(query);
  const all = wordsOf(folded);
  const asked = all.filter(w => !STOP_WORDS.has(w));
  const words = [...new Set(asked.length ? asked : all)];
  const scores = new Map<number, number>();
  if (!words.length) return scores;

  const meant = meaningsIn(folded);
  const rarity = (things: number) => Math.log(1 + s.size / things);
  let whole = 0;
  const count = (answers: Posting, weighs: number) => {
    whole += weighs;
    for (const [thing, a] of answers) scores.set(thing, (scores.get(thing) ?? 0) + a * weighs);
  };
  words.forEach(word => {
    const answers: Posting = new Map();
    for (const [i, q] of fits(s, word, word === all.at(-1))) {
      for (const [thing, weight] of s.posts[i] as Posting) if ((answers.get(thing) ?? 0) < q * weight) answers.set(thing, q * weight);
    }
    for (const m of meant) {
      if (!m.words.includes(bareArabic(word))) continue;
      for (const [thing, weight] of s.meanings[m.group] as Posting) if ((answers.get(thing) ?? 0) < MEANING * weight) answers.set(thing, MEANING * weight);
    }
    // A word nothing knows weighs something: what answers the rest answers less than all.
    count(answers, answers.size ? rarity(answers.size) : rarity(s.size / 12));
  });
  // "By heart", "new phone": words that say it only together, and then say it plainly.
  for (const m of meant) {
    const things = s.meanings[m.group] as Posting;
    if (m.words.length > 1 && things.size) count(things, rarity(things.size) * 1.5);
  }
  for (const [thing, sum] of scores) {
    const score = sum / whole;
    if (score < 0.3) scores.delete(thing);
    else scores.set(thing, score);
  }

  // Written apart where the name is one word, or the other way ("ya seen", "al fatiha").
  const joined = folded.replace(/ /g, '');
  if (all.length > 1 && all.length < 4 && joined.length >= 5 && !HAN.test(joined)) {
    for (const [i, q] of fits(s, joined, true)) {
      if (q < 0.7) continue;
      for (const [thing, weight] of s.posts[i] as Posting) if ((scores.get(thing) ?? 0) < q * weight) scores.set(thing, q * weight);
    }
  }
  return scores;
}
