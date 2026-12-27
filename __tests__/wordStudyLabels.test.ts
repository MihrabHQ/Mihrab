/**
 * Every tag the corpus uses has a label, in every locale, and a word's
 * grammar never shows a raw tag (docs/quran-word-study-plan.md §5.1, §5.7).
 * Every locale has its own words for them; English and Arabic follow the
 * corpus's documentation, the other eleven await native review (the
 * progress file lists them). The treebank's relations, phrase kinds and
 * hidden nodes are labelled too.
 */
import * as fs from 'fs';
import * as path from 'path';
import { labelKeys, spacedRoot, stemLine, tagKey, wordGrammar, wordRoots, type Translate } from '../src/quran/wordStudy/labels';
import { parseWordLine, type StemSegment } from '../src/quran/wordStudy/parse';
import { toArabic } from '../src/quran/wordStudy/buckwalter';
import {
  ATTACHED_PRONOUNS,
  FEATURES,
  MOODS,
  POS_TAGS,
  PREFIXES,
  SPECIAL_GROUPS,
  EDGE_LABELS,
  HIDDEN_KINDS,
  PHRASE_KINDS,
} from '../src/quran/wordStudy/tags';

const LOCALES = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];
const load = (l: string) =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'i18n', 'locales', `${l}.json`), 'utf8'));
const get = (o: Record<string, unknown>, key: string): unknown =>
  key.split('.').reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), o);

/** Every label key the inventory needs. */
const KEYS = [
  ...POS_TAGS.map(labelKeys.pos),
  ...PREFIXES.map(labelKeys.prefix),
  ...FEATURES.map(labelKeys.feature),
  ...ATTACHED_PRONOUNS.map(labelKeys.feature),
  ...MOODS.map(labelKeys.mood),
  ...SPECIAL_GROUPS.map(g => labelKeys.sp(toArabic(g))),
  labelKeys.part('en'),
  labelKeys.part('voc'),
  labelKeys.part('subj'),
  labelKeys.deriv('actPcpl'),
  labelKeys.deriv('passPcpl'),
  ...EDGE_LABELS.map(labelKeys.rel),
  ...PHRASE_KINDS.map(labelKeys.phrase),
  ...HIDDEN_KINDS.map(labelKeys.hidden),
  labelKeys.hidden('PRON'),
];

/** A `t` over one locale file, with interpolation — enough to read the lines. */
function tFor(lang: string): Translate {
  const j = load(lang);
  return ((key: string, opts?: Record<string, unknown>) => {
    const v = get(j, key);
    if (typeof v !== 'string') throw new Error(`${lang}: no label ${key}`);
    return v.replace(/\{\{(\w+)\}\}/g, (_, k) => String(opts?.[k] ?? ''));
  }) as unknown as Translate;
}

describe('labels', () => {
  it('makes a key of every tag, none with a namespace colon or brackets', () => {
    expect(tagKey('w:CONJ')).toBe('w_CONJ');
    expect(tagKey('(IV)')).toBe('IV');
    for (const k of KEYS) expect(k).toMatch(/^wordStudy\.[a-z]+\.[A-Za-z0-9_]+$/);
    expect(new Set(KEYS).size).toBe(KEYS.length - ATTACHED_PRONOUNS.length); // pronouns reuse the person labels
  });

  it.each(LOCALES)('%s has every label', lang => {
    const j = load(lang);
    const missing = KEYS.filter(k => {
      const v = get(j, k);
      return typeof v !== 'string' || v.trim() === '';
    });
    expect(missing).toEqual([]);
  });

  it('writes Arabic for every label, not the English', () => {
    const en = load('en');
    const ar = load('ar');
    const same = KEYS.filter(k => get(en, k) === get(ar, k));
    expect(same).toEqual([]);
    for (const k of KEYS) expect(String(get(ar, k))).toMatch(/[؀-ۿ]/);
  });
});

describe('a word’s grammar, in English', () => {
  const t = tFor('en');
  const stems = (line: string) => parseWordLine(line).filter((s): s is StemSegment => s.k === 'stem');

  it('reads a noun with a preposition (1:1:1, bismi)', () => {
    const segs = parseWordLine('bi+ POS:N LEM:{som ROOT:smw M GEN');
    expect(wordGrammar(t, segs)).toEqual({
      stems: ['Noun · masculine · genitive'],
      with: 'the preposition بِ',
      ending: null,
      attached: null,
    });
    expect(wordRoots(segs)).toEqual(['سمو']);
    expect(spacedRoot('سمو')).toBe('س م و');
  });

  it('reads a verb’s aspect, mood, form and person in that order (1:5:4, 2:6:9)', () => {
    expect(stemLine(t, stems('POS:V IMPF (X) LEM:{sotaEiynu ROOT:Ewn 1P')[0])).toBe(
      'Verb · imperfect · form X · 1st person plural',
    );
    expect(stemLine(t, stems('POS:V IMPF (IV) LEM:>an*ara ROOT:n*r 2MS MOOD:JUS PRON:3MP')[0])).toBe(
      'Verb · imperfect · jussive · form IV · 2nd person masculine singular',
    );
  });

  it('names a participle whole', () => {
    expect(stemLine(t, stems('Al+ POS:ADJ ACT PCPL (X) LEM:m~usotaqiym ROOT:qwm M ACC')[0])).toBe(
      'Adjective · active participle · form X · masculine · accusative',
    );
    expect(stemLine(t, stems('Al+ POS:N PASS PCPL LEM:magoDuwb ROOT:gDb M GEN')[0])).toBe(
      'Noun · passive participle · masculine · genitive',
    );
    expect(stemLine(t, stems('POS:V PERF PASS (IV) LEM:>anzala ROOT:nzl 3MS')[0])).toBe(
      'Verb · perfect · passive · form IV · 3rd person masculine singular',
    );
  });

  it('reads the definite article, the SP group, two stems, the nūn, the vocative and two pronouns', () => {
    expect(wordGrammar(t, parseWordLine('Al+ POS:N LEM:Hamod ROOT:Hmd M NOM')).with).toBe('the definite article ال');
    expect(stemLine(t, stems('POS:NEG LEM:laA SP:<in~')[0])).toBe('Negative particle · of the sisters of إنّ');
    expect(wordGrammar(t, parseWordLine('w:REM+ POS:P LEM:min POS:REL LEM:maA')).stems).toEqual([
      'Preposition',
      'Relative pronoun',
    ]);
    expect(wordGrammar(t, parseWordLine('POS:V IMPF LEM:>ataY ROOT:Aty 3MS +n:EMPH PRON:2MP'))).toMatchObject({
      ending: 'the energetic nūn',
      attached: '2nd person masculine plural',
    });
    expect(wordGrammar(t, parseWordLine('POS:PN LEM:{ll~ahum~a ROOT:Alh ACC +VOC')).ending).toBe('the vocative mīm');
    expect(
      wordGrammar(t, parseWordLine('f:RSLT+ sa+ POS:V IMPF LEM:kafaY` ROOT:kfy 3MS PRON:2MS PRON:3MP')),
    ).toMatchObject({
      with: 'the result particle فَ, the future particle سَ',
      attached: '2nd person masculine singular, 3rd person masculine plural',
    });
  });

  it('never shows a raw tag, for any excerpt word', () => {
    const samples: { morphology: string }[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, 'fixtures', 'wordStudy', 'samples.json'), 'utf8'),
    );
    const raw = new RegExp(`(^|[\\s·,])(${[...POS_TAGS, ...FEATURES.filter(f => !f.startsWith('('))].join('|')})($|[\\s·,])`);
    for (const s of samples) {
      const g = wordGrammar(t, parseWordLine(s.morphology));
      for (const line of [...g.stems, g.with, g.ending, g.attached]) if (line) expect(line).not.toMatch(raw);
    }
  });
});

describe('a word’s grammar, in Arabic', () => {
  const t = tFor('ar');
  it('uses the traditional terms', () => {
    const segs = parseWordLine('POS:V IMPF (X) LEM:{sotaEiynu ROOT:Ewn 1P');
    expect(wordGrammar(t, segs).stems).toEqual(['فعل · مضارع · على وزن اسْتَفْعَلَ · متكلّم جمع']);
    expect(wordGrammar(t, parseWordLine('bi+ POS:N LEM:{som ROOT:smw M GEN'))).toMatchObject({
      stems: ['اسم · مذكّر · مجرور'],
      with: 'حرف الجر الباء',
    });
  });
});
