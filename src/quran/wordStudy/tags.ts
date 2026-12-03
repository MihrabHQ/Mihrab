/**
 * Every tag the Quranic Arabic Corpus uses, as measured from the pinned
 * files (docs/quran-word-study-plan.md §2.3, §2.4). The parser accepts
 * these and nothing else: a tag outside them is an error, never a guess,
 * so a changed file fails loudly instead of showing a reader something
 * the labels do not cover.
 */

/** Prefix tokens, without their trailing `+` (24). */
export const PREFIXES = [
  'Al', 'w:CONJ', 'bi', 'l:P', 'f:REM', 'w:REM', 'l:EMPH', 'f:CONJ', 'A:INTG', 'f:RSLT',
  'ya', 'l:PRP', 'ka', 'w:CIRC', 'f:SUP', 'sa', 'f:CAUS', 'l:IMPV', 'w:SUP', 'w:P',
  'ha', 'ta', 'A:EQ', 'w:COM',
] as const;
export type Prefix = (typeof PREFIXES)[number];

/** Parts of speech, the values of `POS:` (34). */
export const POS_TAGS = [
  'N', 'V', 'P', 'PN', 'REL', 'PRON', 'NEG', 'ACC', 'ADJ', 'T', 'DEM', 'COND', 'CONJ', 'SUB',
  'LOC', 'RES', 'INTG', 'CERT', 'PRO', 'PREV', 'RET', 'EXP', 'INC', 'EXL', 'AMD', 'INT',
  'FUT', 'ANS', 'EXH', 'SUR', 'AVR', 'INL', 'SUP', 'IMPN',
] as const;
export type PosTag = (typeof POS_TAGS)[number];

/** Gender and number. `P` is a plural with no gender (أُولَٰٓئِكَ). */
export const GENDER_NUMBER = ['M', 'F', 'MS', 'FS', 'MD', 'FD', 'MP', 'FP', 'P'] as const;
export const CASES = ['NOM', 'ACC', 'GEN'] as const;
export const ASPECTS = ['PERF', 'IMPF', 'IMPV'] as const;
export type Aspect = (typeof ASPECTS)[number];
export const VOICES = ['ACT', 'PASS'] as const;
/** Derived nouns: participle, verbal noun. */
export const DERIVATIONS = ['PCPL', 'VN'] as const;
/** Verb forms II–XII; no mark means form I. */
export const VERB_FORMS = [
  '(II)', '(III)', '(IV)', '(V)', '(VI)', '(VII)', '(VIII)', '(IX)', '(X)', '(XI)', '(XII)',
] as const;
/** Person, gender and number of a verb or pronoun. */
export const PERSONS = [
  '1S', '1P', '2MS', '2FS', '2D', '2MD', '2FD', '2MP', '2FP',
  '3MS', '3FS', '3D', '3MD', '3FD', '3MP', '3FP',
] as const;
export type Person = (typeof PERSONS)[number];

/** Every bare feature token (47). */
export const FEATURES: readonly string[] = [
  ...GENDER_NUMBER, ...CASES, 'INDEF', ...ASPECTS, ...VOICES, ...DERIVATIONS,
  ...VERB_FORMS, ...PERSONS,
];

/** `MOOD:` values: jussive, subjunctive. No mood on an imperfect is indicative. */
export const MOODS = ['JUS', 'SUBJ'] as const;
export type Mood = (typeof MOODS)[number];

/** `PRON:` values, the attached pronoun (14). */
export const ATTACHED_PRONOUNS = [
  '3MP', '3MS', '2MP', '1P', '2MS', '3FS', '1S', '3FP', '3D', '3MD', '2D', '2FS', '2FP', '2MD',
] as const;

/**
 * `SP:` values in the corpus's transliteration: إنّ and its sisters, كان and
 * its sisters, كاد and its sisters.
 */
export const SPECIAL_GROUPS = ['<in~', 'kaAn', 'kaAd'] as const;

// ---- syntax.txt -------------------------------------------------------

/** Hidden nodes written `KIND(*)`; `PRON(…)` is the tenth kind (below). */
export const HIDDEN_KINDS = ['N', 'V', 'ADJ', 'VOC', 'ACC', 'SUB', 'P', 'T'] as const;
/** The pronouns a hidden `PRON(…)` node is written with. */
export const HIDDEN_PRONOUNS = [
  'هُوَ', 'أَنتَ', 'نَحْنُ', 'هِىَ', 'أَنَا', 'هُم', 'أَنتُم',
] as const;
/** Phrase kinds (6). */
export const PHRASE_KINDS = ['PP', 'VS', 'NS', 'SC', 'CS', 'S'] as const;
/** Relation labels, `label(dependent - head)` (45). */
export const EDGE_LABELS = [
  'adj', 'amd', 'ans', 'app', 'avr', 'caus', 'cert', 'circ', 'cog', 'com', 'cond', 'conj',
  'cpnd', 'emph', 'eq', 'exh', 'exl', 'exp', 'fut', 'gen', 'impv', 'imrs', 'inc', 'int',
  'intg', 'link', 'neg', 'obj', 'pass', 'poss', 'pred', 'predx', 'prev', 'pro', 'prp', 'res',
  'ret', 'rslt', 'spec', 'sub', 'subj', 'subjx', 'sup', 'sur', 'voc',
] as const;
