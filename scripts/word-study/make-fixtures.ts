#!/usr/bin/env node
/**
 * The word-study test fixtures (docs/quran-word-study-plan.md, T1).
 *
 *   node scripts/word-study/make-fixtures.ts [cacheDir]   (default /tmp/mihrab-word-study)
 *
 * Fetches the four pinned files of the Quranic Arabic Corpus
 * (pinned in src/quran/wordStudy/wordStudySource.ts) and the corpus's
 * located morphology v0.4 (LOCATED_REFERENCE below),
 * checks every one against its size and SHA-256, and writes into
 * __tests__/fixtures/wordStudy/:
 *
 *   ayahWordCounts.json  the corpus's word count for every āyah, from v0.4
 *                        (the four files carry no locations; this is how a
 *                        line is placed)
 *   samples.json         chosen words: their location, their morphology
 *                        line and their meaning line, VERBATIM
 *   lemmas.txt           the lemma lines the samples need, verbatim
 *   syntax.txt           the treebank graphs of the sample āyahs, verbatim
 *   totals.json          line and graph counts of the whole files
 *   NOTICE.txt           the corpus's notice (scripts/word-study/NOTICE.txt)
 *
 * Nothing in a fixture is edited: an excerpt is whole lines (or whole
 * graphs) of the pinned files, and the notice travels with them.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..', '..');
import { readWordStudySource } from './source.ts';

const source: any = readWordStudySource();
/**
 * The corpus's located morphology v0.4 (Kais Dukes, GNU GPL), used only
 * here, to place the unlocated lines of the four files. Never shipped and
 * never read by the app. The corpus offers it only through an e-mail form,
 * so this is a copy on GitHub (Git LFS), pinned by its hash.
 */
const LOCATED_REFERENCE = {
  url: 'https://media.githubusercontent.com/media/AhmedSaadi0/quran-words/HEAD/data/quranic-corpus-morphology-0.4.txt',
  bytes: 6181227,
  sha256: '910b721a8f04f4334ac5d4c62b19e858f5d720c525bb975f2e750ea2c6bb532d',
};
const cache = path.resolve(process.argv[2] || '/tmp/mihrab-word-study');
const out = path.join(root, '__tests__', 'fixtures', 'wordStudy');

function sha256(buf: crypto.BinaryLike | NonSharedBuffer) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function pinned(name: string, url: string | Request, bytes: number, hash: string) {
  const file = path.join(cache, name);
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file);
    if (buf.length === bytes && sha256(buf) === hash) return buf;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} from ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length !== bytes) throw new Error(`${name}: ${buf.length} bytes, pinned ${bytes}`);
  if (sha256(buf) !== hash) throw new Error(`${name}: SHA-256 is not the pinned one`);
  fs.writeFileSync(file, buf);
  return buf;
}

function lines(buf: NonSharedBuffer) {
  const text = buf.toString('utf8');
  const all = text.split('\n');
  if (all[all.length - 1] === '') all.pop();
  return all;
}

async function main() {
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(out, { recursive: true });

  const files: any = {};
  for (const f of source.files) {
    files[f.name] = await pinned(f.name, source.original(f), f.bytes, f.sha256);
  }
  const ref = LOCATED_REFERENCE;
  const v04 = await pinned('morphology-0.4.txt', ref.url, ref.bytes, ref.sha256);

  // ── Locations, from v0.4: one entry per WORD, in muṣḥaf order ─────────
  const words: any[][] = []; // [surah, ayah, word]
  const seen = new Set<any>();
  for (const line of lines(v04)) {
    if (!line.startsWith('(')) continue;
    const [s, a, w] = line.slice(1, line.indexOf(')')).split(':').map(Number);
    const key = `${s}:${a}:${w}`;
    if (!seen.has(key)) {
      seen.add(key);
      words.push([s, a, w]);
    }
  }
  const counts = Array.from({ length: 114 }, () => []);
  for (const [s, a, w] of words) {
    const c: any = counts[s - 1];
    while (c.length < a) c.push(0);
    c[a - 1] = Math.max(c[a - 1], w);
  }

  const morphology = lines(files['morphology.txt']);
  const meanings = lines(files['word-by-word.txt']);
  const lemmaLines = lines(files['lemmas.txt']);
  const syntaxText = files['syntax.txt'].toString('utf8');
  if (morphology.length !== words.length || meanings.length !== words.length) {
    throw new Error(
      `lines: morphology ${morphology.length}, meanings ${meanings.length}, located words ${words.length}`,
    );
  }
  const indexOf = new Map(words.map(([s, a, w], i) => [`${s}:${a}:${w}`, i]));

  // ── The samples ───────────────────────────────────────────────────────
  const firstWhere = (test: any) => {
    const i = morphology.findIndex(test);
    if (i < 0) throw new Error('no sample for ' + test);
    return words[i].join(':');
  };
  const wanted = new Set<any>();
  // Al-Fātiḥah whole, and the first five āyahs of al-Baqarah.
  for (const [s, a, w] of words) {
    if (s === 1 || (s === 2 && a <= 5)) wanted.add(`${s}:${a}:${w}`);
  }
  for (const loc of [
    '2:38:6', // +n:EMPH with an attached pronoun
    '2:96:1', // two prefixes, +n:EMPH, pronoun
    '3:26:2', // +VOC (اللَّهُمَّ)
    '6:150:2', // هَلُمَّ — the treebank's one unexplained word
    '37:130:3', // one word written with a space
  ]) {
    wanted.add(loc);
  }
  wanted.add(firstWhere((l: string) => (l.match(/(^| )POS:/g) || []).length > 1)); // two stems
  wanted.add(firstWhere((l: { includes: (arg0: string) => string | string[]; }) => l.includes('MOOD:JUS')));
  wanted.add(firstWhere((l: { includes: (arg0: string) => string | string[]; }) => l.includes('MOOD:SUBJ')));
  wanted.add(firstWhere((l: { includes: (arg0: string) => string | string[]; }) => l.includes('SP:kaAn')));
  wanted.add(firstWhere((l: { includes: (arg0: string) => string | string[]; }) => l.includes('SP:kaAd')));
  wanted.add(firstWhere((l: string) => / P( |$)/.test(l))); // plural, no gender
  wanted.add(firstWhere((l: string) => /^POS:V PERF/.test(l) && / 2MS( |$)/.test(l))); // subject suffix

  const samples = [...wanted]
    .map((loc) => [loc, indexOf.get(loc)])
    .sort((x: any, y: any) => x[1] - y[1])
    .map(([loc, i]) => ({ loc, line: i + 1, morphology: morphology[i], meaning: meanings[i] }));

  // The lemma lines those samples' stems need (verbatim), keyed as the file is.
  const lemmaKeys: any = new Set<any>();
  for (const sm of samples) {
    for (const m of sm.morphology.matchAll(/(?:^| )LEM:(\S+)/g)) lemmaKeys.add(m[1]);
  }
  const lemmaExcerpt = lemmaLines.filter((l) => lemmaKeys.has(l.split('\t')[0]));

  // The graphs of the sample āyahs (verbatim), in file order.
  const graphs = syntaxText.split('\ngo\n').map((g: string) => g.replace(/^\n+/, '')).filter((g: string) => g.trim());
  const sampleAyahs = new Set(samples.map((sm) => sm.loc.split(':').slice(0, 2).join(':')));
  const graphExcerpt = graphs.filter((g: string) => {
    for (const m of g.matchAll(/= word\((\d+):(\d+):\d+\)/g)) {
      if (sampleAyahs.has(`${m[1]}:${m[2]}`)) return true;
    }
    return false;
  });

  const totals: any = {
    words: words.length,
    ayahs: counts.reduce((n, c) => n + c.length, 0),
    lines: {
      'morphology.txt': morphology.length,
      'word-by-word.txt': meanings.length,
      'lemmas.txt': lemmaLines.length,
    },
    graphs: graphs.length,
  };

  const json: any = (v: { loc: unknown; line: any; morphology: any; meaning: any; }[]) => JSON.stringify(v, null, 1) + '\n';
  fs.writeFileSync(
    path.join(out, 'ayahWordCounts.json'),
    JSON.stringify({ source: 'Quranic Arabic Corpus morphology v0.4, word count per ayah', counts }) + '\n',
  );
  fs.writeFileSync(path.join(out, 'samples.json'), json(samples));
  fs.writeFileSync(path.join(out, 'lemmas.txt'), lemmaExcerpt.join('\n') + '\n');
  fs.writeFileSync(path.join(out, 'syntax.txt'), graphExcerpt.join('\ngo\n') + '\ngo\n');
  fs.writeFileSync(path.join(out, 'totals.json'), json(totals));
  fs.copyFileSync(path.join(import.meta.dirname, 'NOTICE.txt'), path.join(out, 'NOTICE.txt'));

  console.log(
    `words ${totals.words}, ayahs ${totals.ayahs}, graphs ${totals.graphs}; ` +
      `${samples.length} samples, ${lemmaExcerpt.length} lemma lines, ${graphExcerpt.length} graphs -> ${path.relative(root, out)}`,
  );
}

main().catch(e => {
  console.error(e.message || e);
  process.exit(1);
});
