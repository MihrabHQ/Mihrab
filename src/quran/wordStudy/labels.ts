/**
 * What a word's tags say, in the reader's language
 * (docs/quran-word-study-plan.md §5.1, §5.7). Never a raw tag on screen:
 * every tag in `tags.ts` has a key under `wordStudy.*`, and
 * `__tests__/wordStudyLabels.test.ts` fails on one that has not.
 *
 * Tags are not usable as i18n keys as they stand — `w:CONJ` reads as a
 * namespace, `(IV)` is punctuation — so `tagKey` makes one of each.
 */
import { toArabic } from './buckwalter';
import type { Segment, StemSegment } from './parse';
import {
  ASPECTS,
  CASES,
  GENDER_NUMBER,
  PERSONS,
  SPECIAL_GROUPS,
  VERB_FORMS,
} from './tags';
import { keyUnder } from '../../i18n/textKey';
import type { TFunction } from 'i18next';

export type Translate = TFunction;

/** A tag as a key segment: `w:CONJ` → `w_CONJ`, `(IV)` → `IV`. */
export function tagKey(tag: string): string {
  return tag.replace(/:/g, '_').replace(/[()]/g, '');
}

/** The three SP groups, by the Arabic the parser stores. */
const SP_KEYS: Record<string, string> = {
  [toArabic(SPECIAL_GROUPS[0])]: 'inna',
  [toArabic(SPECIAL_GROUPS[1])]: 'kaana',
  [toArabic(SPECIAL_GROUPS[2])]: 'kaada',
};

export const labelKeys = {
  pos: (pos: string) => keyUnder('wordStudy.pos', tagKey(pos)),
  prefix: (t: string) => keyUnder('wordStudy.pre', tagKey(t)),
  feature: (f: string) => keyUnder('wordStudy.f', tagKey(f)),
  mood: (m: string) => keyUnder('wordStudy.mood', m),
  sp: (arabic: string) => keyUnder('wordStudy.sp', SP_KEYS[arabic] ?? arabic),
  part: (p: 'en' | 'voc' | 'subj') => keyUnder('wordStudy.part', p),
  deriv: (d: 'actPcpl' | 'passPcpl') => keyUnder('wordStudy.deriv', d),
  /** A treebank relation (`EDGE_LABELS`). */
  rel: (label: string) => keyUnder('wordStudy.rel', label),
  /** A phrase kind (`PHRASE_KINDS`). */
  phrase: (kind: string) => keyUnder('wordStudy.phrase', kind),
  /** A hidden node's kind (`HIDDEN_KINDS`, and `PRON` with `{{pronoun}}`). */
  hidden: (kind: string) => keyUnder('wordStudy.hidden', kind),
};

const SEP = ' · ';

/**
 * One stem as a line: its part of speech, then what the tags say, in the
 * order a grammar reads them — "Verb · imperfect · jussive · form X · 1st
 * person plural"; "Noun · active participle · masculine · accusative".
 */
export function stemLine(t: Translate, s: StemSegment): string {
  const has = (x: string) => s.f.includes(x);
  const f = (x: string) => t(labelKeys.feature(x));
  const parts = [t(labelKeys.pos(s.pos))];
  for (const a of ASPECTS) if (has(a)) parts.push(f(a));
  if (s.mood) parts.push(t(labelKeys.mood(s.mood)));
  // A participle is named whole ("active participle"); on a verb the voice stands alone.
  if (has('PCPL')) {
    parts.push(
      has('PASS') ? t(labelKeys.deriv('passPcpl')) : has('ACT') ? t(labelKeys.deriv('actPcpl')) : f('PCPL'),
    );
  } else {
    if (has('ACT')) parts.push(f('ACT'));
    if (has('PASS')) parts.push(f('PASS'));
  }
  if (has('VN')) parts.push(f('VN'));
  for (const v of VERB_FORMS) if (has(v)) parts.push(f(v));
  for (const p of PERSONS) if (has(p)) parts.push(f(p));
  for (const g of GENDER_NUMBER) if (has(g)) parts.push(f(g));
  for (const c of CASES) if (has(c)) parts.push(f(c));
  if (has('INDEF')) parts.push(f('INDEF'));
  if (s.sp) parts.push(t(labelKeys.sp(s.sp)));
  const line = parts.join(SEP);
  // "Noun · …": a line starts as a sentence does (no effect on Arabic).
  return line.charAt(0).toLocaleUpperCase() + line.slice(1);
}

export type WordGrammar = {
  /** One line per stem, in order. */
  stems: string[];
  /** The prefixes (and a joined لِ at the end), or null. */
  with: string | null;
  /** The energetic nūn / the vocative mīm, or null. */
  ending: string | null;
  /** The attached pronoun(s), or null. */
  attached: string | null;
};

export function wordGrammar(t: Translate, segs: readonly Segment[]): WordGrammar {
  const list = (xs: string[]) => (xs.length > 0 ? xs.join(', ') : null);
  return {
    stems: segs.flatMap(s => (s.k === 'stem' ? [stemLine(t, s)] : [])),
    with: list(segs.flatMap(s => (s.k === 'pre' ? [t(labelKeys.prefix(s.t))] : []))),
    ending: list(
      segs.flatMap(s => (s.k === 'en' ? [t(labelKeys.part('en'))] : s.k === 'voc' ? [t(labelKeys.part('voc'))] : [])),
    ),
    attached: list(segs.flatMap(s => (s.k === 'pron' ? [t(labelKeys.feature(s.v))] : []))),
  };
}

/** A root's letters spaced, as the card and the root page show it: ر ح م. */
export function spacedRoot(root: string): string {
  return [...root].join(' ');
}

/**
 * Arabic set inside a sentence of another direction, kept whole: without the
 * isolate "Root ع ب د · 275 places" draws as "Root 275 · ع ب د places" —
 * the spaced letters take the number beside them into their own run.
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}

/** The roots of a word, in stem order, without repeats. */
export function wordRoots(segs: readonly Segment[]): string[] {
  const out: string[] = [];
  for (const s of segs) if (s.k === 'stem' && s.root && !out.includes(s.root)) out.push(s.root);
  return out;
}
