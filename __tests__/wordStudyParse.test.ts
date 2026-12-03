/**
 * The word-study parsers on the corpus excerpts in
 * __tests__/fixtures/wordStudy (docs/quran-word-study-plan.md §2.3, §2.4,
 * §4). wordStudyParseFull.test.ts runs the same parsers over the whole
 * files when they are on disk.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  BUCKWALTER_CHARS,
  BuckwalterError,
  lemmaToArabic,
  rootToArabic,
  toArabic,
} from '../src/quran/wordStudy/buckwalter';
import {
  graphAyahs,
  hasSubjectSuffix,
  mainStem,
  nodeSegments,
  parseLemmas,
  parseMeaning,
  parseSyntax,
  parseWordLine,
  WordStudyParseError,
  type GraphWordNode,
  type Segment,
  type StemSegment,
} from '../src/quran/wordStudy/parse';
import {
  ATTACHED_PRONOUNS,
  EDGE_LABELS,
  FEATURES,
  HIDDEN_KINDS,
  HIDDEN_PRONOUNS,
  PHRASE_KINDS,
  POS_TAGS,
  PREFIXES,
} from '../src/quran/wordStudy/tags';

const FIX = path.join(__dirname, 'fixtures', 'wordStudy');
const samples: { loc: string; line: number; morphology: string; meaning: string }[] = JSON.parse(
  fs.readFileSync(path.join(FIX, 'samples.json'), 'utf8'),
);
const lemmaText = fs.readFileSync(path.join(FIX, 'lemmas.txt'), 'utf8');
const syntaxText = fs.readFileSync(path.join(FIX, 'syntax.txt'), 'utf8');
const glosses = parseLemmas(lemmaText);
const sample = (loc: string) => {
  const s = samples.find(x => x.loc === loc);
  if (!s) throw new Error(`no sample ${loc}`);
  return parseWordLine(s.morphology, glosses, loc);
};
const stems = (w: Segment[]) => w.filter((s): s is StemSegment => s.k === 'stem');
const kinds = (w: Segment[]) => w.map(s => (s.k === 'pre' ? `pre:${s.t}` : s.k === 'pron' ? `pron:${s.v}` : s.k));

describe('Buckwalter', () => {
  it('has the 60 pairs of the corpus table and the space', () => {
    expect(BUCKWALTER_CHARS).toHaveLength(61);
    expect(new Set(BUCKWALTER_CHARS.map(c => toArabic(c))).size).toBe(61);
    for (const c of BUCKWALTER_CHARS) {
      if (c !== ' ') expect(toArabic(c)).toMatch(/^[ء-ۭ]$/);
    }
  });

  it('maps every character the corpus uses in roots and lemmas', () => {
    for (const c of '$*ADEHSTZbdfghjklmnqrstvwxyz') expect(() => rootToArabic(`${c}${c}`)).not.toThrow();
    for (const c of "#$&'*,.<>@ADEFHNSTYZ[^_`abdfghijklmnopqrstuvwxyz{}~") expect(() => toArabic(c)).not.toThrow();
  });

  it('gives the known roots and lemmas', () => {
    expect(rootToArabic('smw')).toBe('سمو');
    expect(rootToArabic('rHm')).toBe('رحم');
    expect(rootToArabic('Amn')).toBe('أمن'); // A in a root is the hamza radical
    expect(rootToArabic('Alh')).toBe('أله');
    expect(toArabic('{som')).toBe('ٱسْم');
    expect(toArabic('{ll~ah')).toBe('\u0671\u0644\u0644\u0651\u064E\u0647'); // shadda before fatha, as written
    expect(toArabic('<ilo yaAsiyna')).toBe('إِلْ يَاسِينَ'); // 37:130:3, one word with a space
  });

  it('drops a lemma’s disambiguating digit from what is shown, not from the key', () => {
    expect(lemmaToArabic('maA2')).toBe(toArabic('maA'));
    expect(lemmaToArabic('maA')).toBe('مَا');
  });

  it('throws on a character it does not have, never passing it through', () => {
    expect(() => toArabic('kitaAc')).toThrow(BuckwalterError);
    expect(() => toArabic('Q')).toThrow(/no Arabic for "Q"/);
    expect(() => rootToArabic('k2b')).toThrow(BuckwalterError);
  });
});

describe('tag inventory', () => {
  it('has the counts measured in phase 0', () => {
    expect(PREFIXES).toHaveLength(24);
    expect(POS_TAGS).toHaveLength(34);
    expect(FEATURES).toHaveLength(47);
    expect(new Set(FEATURES).size).toBe(47);
    expect(ATTACHED_PRONOUNS).toHaveLength(14);
    expect(HIDDEN_KINDS.length + 1).toBe(9); // and PRON(…)
    expect(HIDDEN_PRONOUNS).toHaveLength(7);
    expect(PHRASE_KINDS).toHaveLength(6);
    expect(EDGE_LABELS).toHaveLength(45);
  });
});

describe('parseWordLine', () => {
  it('parses every excerpt line', () => {
    expect(samples).toHaveLength(74);
    for (const s of samples) expect(() => parseWordLine(s.morphology, glosses, s.loc)).not.toThrow();
  });

  it('reads a prefix, a stem and its features (1:1:1, bismi)', () => {
    expect(sample('1:1:1')).toEqual([
      { k: 'pre', t: 'bi' },
      { k: 'stem', pos: 'N', lem: 'ٱسْم', lemKey: '{som', root: 'سمو', f: ['M', 'GEN'] },
    ]);
  });

  it('keeps the determiner as a segment of the word (1:1:3)', () => {
    const w = sample('1:1:3');
    expect(kinds(w)).toEqual(['pre:Al', 'stem']);
    expect(stems(w)[0]).toMatchObject({ pos: 'ADJ', root: 'رحم', f: ['MS', 'GEN'] });
  });

  it('reads a word with two stems (2:3:6, wa-mimmā)', () => {
    const w = sample('2:3:6');
    expect(kinds(w)).toEqual(['pre:w:REM', 'stem', 'stem']);
    expect(stems(w).map(s => [s.pos, s.lem])).toEqual([['P', 'مِن'], ['REL', 'مَا']]);
    expect(mainStem(w).pos).toBe('P'); // no root anywhere: the first stem
  });

  it('a stem may have no lemma or root (2:1:1, 2:4:11)', () => {
    expect(sample('2:1:1')).toEqual([{ k: 'stem', pos: 'INL', f: [] }]);
    expect(sample('2:4:11')).toEqual([{ k: 'stem', pos: 'PRON', f: ['3MP'] }]);
  });

  it('reads the verb form, voice and participle (1:6:3, 2:4:4)', () => {
    expect(stems(sample('1:6:3'))[0].f).toEqual(['ACT', 'PCPL', '(X)', 'M', 'ACC']);
    expect(stems(sample('2:4:4'))[0].f).toEqual(['PERF', 'PASS', '(IV)', '3MS']);
  });

  it('reads the moods (2:6:9 jussive, 2:24:5 subjunctive)', () => {
    expect(stems(sample('2:6:9'))[0].mood).toBe('JUS');
    expect(stems(sample('2:24:5'))[0].mood).toBe('SUBJ');
    expect(stems(sample('1:5:2'))[0].mood).toBeUndefined(); // indicative
  });

  it('reads the SP groups in Arabic (2:2:3 إنّ, 2:8:9 كان, 2:20:1 كاد)', () => {
    expect(stems(sample('2:2:3'))[0].sp).toBe(toArabic('<in~'));
    expect(stems(sample('2:8:9'))[0].sp).toBe(toArabic('kaAn'));
    expect(stems(sample('2:20:1'))[0].sp).toBe(toArabic('kaAd'));
  });

  it('reads the plural with no gender (2:5:1)', () => {
    expect(stems(sample('2:5:1'))[0].f).toEqual(['P']);
  });

  it('reads the energetic nūn and the attached pronoun, in order (2:38:6, 2:96:1)', () => {
    expect(kinds(sample('2:38:6'))).toEqual(['stem', 'en', 'pron:2MP']);
    expect(kinds(sample('2:96:1'))).toEqual(['pre:w:REM', 'pre:l:EMPH', 'stem', 'en', 'pron:3MP']);
  });

  it('reads the vocative (3:26:2, Allāhumma)', () => {
    expect(kinds(sample('3:26:2'))).toEqual(['stem', 'voc']);
  });

  it('reads two attached pronouns (2:137, fa-sa-yakfīkahumu)', () => {
    const w = parseWordLine('f:RSLT+ sa+ POS:V IMPF LEM:kafaY` ROOT:kfy 3MS PRON:2MS PRON:3MP');
    expect(kinds(w)).toEqual(['pre:f:RSLT', 'pre:sa', 'stem', 'pron:2MS', 'pron:3MP']);
  });

  it('keeps a joined preposition at the end, where it is written (4:78:30, fa-māli)', () => {
    const w = parseWordLine('f:REM+ POS:INTG LEM:maA l:P+');
    expect(kinds(w)).toEqual(['pre:f:REM', 'stem', 'pre:l:P']);
  });

  it('reads 37:130:3 as one name', () => {
    expect(sample('37:130:3')).toEqual([
      { k: 'stem', pos: 'PN', lem: toArabic('<iloyaAs'), lemKey: '<iloyaAs', g: 'Elijah', f: ['GEN'] },
    ]);
  });

  it('attaches the gloss of the lemma where lemmas.txt has one', () => {
    expect(stems(sample('2:38:6'))[0].g).toBe('to come, to bring');
    expect(stems(sample('1:1:2'))[0].g).toBe('Allah'); // the third column is not the gloss
    expect(stems(sample('1:1:1'))[0].g).toBeUndefined();
  });

  it('leads with the first rooted stem', () => {
    const w = parseWordLine('ya+ POS:N LEM:{bon ROOT:bny M ACC POS:N LEM:>um~ ROOT:Amm FS GEN PRON:1S');
    expect(mainStem(w).root).toBe('بني');
    expect(mainStem(parseWordLine('POS:ACC LEM:<in~ SP:<in~ POS:PREV LEM:maA')).pos).toBe('ACC');
  });

  it.each([
    ['', 'empty'],
    [' POS:N', 'leading space'],
    ['POS:N  M', 'double space'],
    ['POS:N GEN ', 'trailing space'],
    ['bi+', 'no stem'],
    ['POS:XX', 'unknown part of speech'],
    ['POS:N LEM:kitaAb ZZZ', 'unknown feature'],
    ['POS:N LEM:kitaAb CASE:GEN', 'unknown keyed tag'],
    ['zz+ POS:N', 'unknown prefix'],
    ['POS:N bi+ POS:N', 'a prefix inside the word'],
    ['POS:N LEM:maA w:CONJ+', 'a trailing prefix other than l:P'],
    ['PRON:3MS POS:N', 'a pronoun before the stem'],
    ['POS:N PRON:3MS POS:N', 'a stem after a suffix'],
    ['POS:N PRON:3MS +VOC', 'the vocative after a pronoun'],
    ['POS:V +n:EMPH +n:EMPH', 'two energetic nūns'],
    ['POS:V PRON:1S PRON:2MS PRON:3MS', 'three pronouns'],
    ['POS:N PRON:4MS', 'unknown pronoun'],
    ['POS:N LEM:a LEM:b', 'two lemmas'],
    ['POS:N ROOT:ktb ROOT:qrA', 'two roots'],
    ['POS:N ROOT:k', 'a one-letter root'],
    ['POS:N M M', 'a feature twice'],
    ['POS:V MOOD:IND', 'unknown mood'],
    ['POS:V SP:layosa', 'unknown SP group'],
    ['POS:N LEM:kitaAc', 'a lemma letter the table lacks'],
    ['M POS:N', 'a feature before any stem'],
  ])('rejects %j (%s)', line => {
    expect(() => parseWordLine(line)).toThrow(Error);
  });

  it('names where a line failed', () => {
    expect(() => parseWordLine('POS:XX', undefined, 'morphology.txt line 9')).toThrow(
      new WordStudyParseError('morphology.txt line 9: unknown part of speech "POS:XX"'),
    );
  });
});

describe('the treebank’s segments (§2.4)', () => {
  const verb = (f: string) => stems(parseWordLine(`POS:V ${f}`))[0];

  it('gives a perfect verb a subject suffix except in 3MS and 3FS', () => {
    expect(hasSubjectSuffix(verb('PERF 3MS'), false)).toBe(false);
    expect(hasSubjectSuffix(verb('PERF 3FS'), false)).toBe(false);
    for (const p of ['1S', '1P', '2MS', '3MP', '3FD']) expect(hasSubjectSuffix(verb(`PERF ${p}`), false)).toBe(true);
  });

  it('gives an imperfect one only in the dual and the plural of the 2nd and 3rd person', () => {
    for (const p of ['2D', '2FD', '2FP', '2MD', '2MP', '3FD', '3FP', '3MD', '3MP']) {
      expect(hasSubjectSuffix(verb(`IMPF ${p}`), false)).toBe(true);
    }
    for (const p of ['1S', '1P', '2MS', '2FS', '3MS', '3FS']) expect(hasSubjectSuffix(verb(`IMPF ${p}`), false)).toBe(false);
  });

  it('with the energetic nūn, not in the masculine plural, whose wāw it replaces', () => {
    expect(hasSubjectSuffix(verb('IMPF 2MP'), true)).toBe(false);
    expect(hasSubjectSuffix(verb('IMPF 3MP'), true)).toBe(false);
    expect(hasSubjectSuffix(verb('IMPF 3MD'), true)).toBe(true);
    expect(hasSubjectSuffix(verb('IMPF 2FP'), true)).toBe(true);
  });

  it('gives an imperative one in 2D 2FP 2FS 2MD 2MP 3FP 3MP', () => {
    for (const p of ['2D', '2FP', '2FS', '2MD', '2MP', '3FP', '3MP']) expect(hasSubjectSuffix(verb(`IMPV ${p}`), false)).toBe(true);
    expect(hasSubjectSuffix(verb('IMPV 2MS'), false)).toBe(false);
  });

  it('never gives a noun or a verb without a person one', () => {
    expect(hasSubjectSuffix(stems(sample('1:4:1'))[0], false)).toBe(false);
    expect(hasSubjectSuffix(verb('PERF'), false)).toBe(false);
  });

  it('drops the determiner and puts the subject suffix after the verb stem', () => {
    expect(kinds(nodeSegments(sample('2:2:7')))).toEqual(['pre:l:P', 'stem']);
    expect(kinds(nodeSegments(sample('2:3:7')))).toEqual(['stem', 'subj', 'pron:3MP']); // razaqnāhum, 1P
    expect(kinds(nodeSegments(sample('1:7:3')))).toEqual(['stem', 'subj']); // anʿamta, 2MS
    expect(kinds(nodeSegments(sample('2:24:5')))).toEqual(['stem', 'subj']); // tafʿalū, 2MP
    expect(kinds(nodeSegments(sample('2:96:1')))).toEqual(['pre:w:REM', 'pre:l:EMPH', 'stem', 'en', 'pron:3MP']);
    expect(kinds(nodeSegments(sample('3:26:2')))).toEqual(['stem', 'voc']);
  });

  it('matches the treebank’s node count for every excerpt word in the excerpt graphs but 6:150:2', () => {
    const graphs = parseSyntax(syntaxText);
    const counts = new Map<string, number>();
    for (const g of graphs) {
      for (const n of g.nodes) {
        if (!Array.isArray(n)) continue;
        const loc = `${n[0]}:${n[1]}:${n[2]}`;
        counts.set(loc, Math.max(counts.get(loc) ?? 0, n[3] + 1));
      }
    }
    const checked: string[] = [];
    const missed: string[] = [];
    for (const s of samples) {
      const c = counts.get(s.loc);
      if (c === undefined) continue;
      checked.push(s.loc);
      if (nodeSegments(parseWordLine(s.morphology)).length !== c) missed.push(s.loc);
    }
    expect(checked.length).toBeGreaterThan(60);
    expect(missed).toEqual(['6:150:2']);
    // halumma: the rule counts hā, the stem and a 2MP subject; the treebank two nodes.
    expect(nodeSegments(sample('6:150:2'))).toHaveLength(3);
    expect(counts.get('6:150:2')).toBe(2);
  });
});

describe('parseMeaning', () => {
  it('keeps the meaning exactly as published', () => {
    expect(parseMeaning('(of) Allah,')).toBe('(of) Allah,');
    expect(parseMeaning('"O Allah!')).toBe('"O Allah!');
  });
  it('rejects an empty line or a tab', () => {
    expect(() => parseMeaning('')).toThrow(WordStudyParseError);
    expect(() => parseMeaning('  ')).toThrow(WordStudyParseError);
    expect(() => parseMeaning('a\tb')).toThrow(WordStudyParseError);
  });
});

describe('parseLemmas', () => {
  it('reads the excerpt, the third column ignored', () => {
    expect(glosses.size).toBe(22);
    expect(glosses.get('>ataY')).toBe('to come, to bring');
    expect(glosses.get('{ll~ah')).toBe('Allah');
    expect(glosses.get('A^xir')).toBe('Hereafter, end, last, later generations');
  });
  it('joins both glosses of a lemma listed twice, in the file’s order', () => {
    const m = parseLemmas('tabay~ana\tto investigate\nkaAda\tto be near\ntabay~ana\tto become clear\n');
    expect(m.get('tabay~ana')).toBe('to investigate; to become clear');
    expect(m.size).toBe(2);
  });
  it.each([
    ['kaAda'],
    ['kaAda\t'],
    ['kaAda\tto be\tnear\textra'],
    ['kaAda \tto be near'],
    ['kaAc\tto be near'],
    ['\n'],
  ])('rejects %j', text => {
    expect(() => parseLemmas(text)).toThrow(Error);
  });
});

describe('parseSyntax', () => {
  const graphs = parseSyntax(syntaxText);

  it('reads every excerpt graph', () => {
    expect(graphs).toHaveLength(54);
  });

  it('reads 1:1 exactly, with one numbering for nodes and phrases', () => {
    expect(graphs[0]).toEqual({
      nodes: [
        { hidden: 'V' },
        [1, 1, 1, 0, false],
        [1, 1, 1, 1, false],
        [1, 1, 2, 0, false],
        [1, 1, 3, 0, false],
        [1, 1, 4, 0, false],
      ],
      phrases: [{ kind: 'PP', from: 1, to: 2 }],
      edges: [
        { label: 'gen', dep: 2, head: 1 },
        { label: 'link', dep: 6, head: 0 }, // n7, the phrase, hangs from n1
        { label: 'poss', dep: 3, head: 2 },
        { label: 'adj', dep: 4, head: 3 },
        { label: 'adj', dep: 5, head: 3 },
      ],
    });
    expect(graphAyahs(graphs[0])).toEqual(['1:1']);
  });

  it('marks a word shown again from an earlier graph, and does not count its āyah', () => {
    const g = graphs[2];
    expect(g.nodes[0]).toEqual([1, 2, 2, 0, true]);
    expect(graphAyahs(g)).toEqual(['1:3']);
  });

  it('reads a hidden pronoun with its Arabic', () => {
    const pron = graphs.flatMap(g => g.nodes).find(n => !Array.isArray(n) && n.hidden === 'PRON');
    expect(pron).toEqual({ hidden: 'PRON', pronoun: expect.stringMatching(/^[ء-ْ]+$/) });
  });

  it('gives each segment of a word its node index (2:96:1)', () => {
    const nodes = graphs.flatMap(g => g.nodes).filter((n): n is GraphWordNode => Array.isArray(n));
    expect(nodes.filter(n => n[0] === 2 && n[1] === 96 && n[2] === 1).map(n => n[3])).toEqual([0, 1, 2, 3, 4]);
  });

  const G = '-- words\nn1 = word(1:1:1)\nn2 = word(1:1:2)\n\n-- edges\nposs(n2 - n1)\n\ngo\n';

  it('reads a minimal graph', () => {
    expect(parseSyntax(G)).toHaveLength(1);
    expect(parseSyntax('')).toEqual([]);
  });

  it.each([
    [G.replace(/go\n$/, ''), 'no final go'],
    [G.replace('poss(', 'own('), 'unknown relation'],
    [G.replace('n2 = word', 'n3 = word'), 'a node out of sequence'],
    [G.replace('poss(n2 - n1)', 'poss(n2 - n9)'), 'an edge to nothing'],
    [G.replace('-- edges\n', ''), 'a line outside a section'],
    [G.replace('-- words\n', '-- edges\nposs(n2 - n1)\n-- words\n'), 'sections out of order'],
    [G.replace('n2 = word(1:1:2)', 'n2 = X(*)'), 'unknown hidden node'],
    [G.replace('n2 = word(1:1:2)', 'n2 = PRON(هُمَا)'), 'unknown hidden pronoun'],
    [G.replace('n2 = word(1:1:2)', 'n2 = word(1:1)'), 'a malformed location'],
    [G.replace('n2 = word(1:1:2)', 'n2 = word(1:0:2)'), 'a zero in a location'],
    [G.replace('\n\n-- edges', '\n\n-- phrases\nn3 = XP(n1 - n2)\n\n-- edges'), 'unknown phrase kind'],
    [G.replace('n1 = word(1:1:1)', 'n1 = reference(1:1:1)').replace('n2 = word(1:1:2)', 'n2 = N(*)'), 'no word of its own'],
  ])('rejects a graph with %#: %s', text => {
    expect(() => parseSyntax(text as string)).toThrow(WordStudyParseError);
  });
});
