#!/usr/bin/env node
/**
 * Build the whole word-study index from the real corpus files, with the
 * app's own parser and builder, and check it against the totals of
 * docs/quran-word-study-plan.md §2 (77,429 words, 1,642 roots, 488
 * two-stem words, 7,373 graphs over 2,436 āyahs, the segment rule right
 * for 34,879 of 34,880 word lines, root رحم at 339 places in 62 surahs).
 *
 *   node scripts/word-study/check-index.ts [cacheDir]   (default /tmp/mihrab-word-study)
 *
 * The files are fetched and checked against their pins by
 * make-fixtures.ts (which also rewrites the fixtures, byte-identical when
 * nothing changed); then the parser and index checks run over them.
 * Exits non-zero on any difference.
 */
import { spawnSync } from 'child_process';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..', '..');
const cache = path.resolve(process.argv[2] || '/tmp/mihrab-word-study');

const step = (cmd: string, args: readonly string[], env = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status || 1);
};

step('node', ['scripts/word-study/make-fixtures.ts', cache]);
const env = { WORD_STUDY_DIR: cache };
// Jest refuses NODE_ENV=production, which some shells export.
delete process.env.NODE_ENV;
step('npx', ['jest', '--ci', 'wordStudyParseFull', 'wordStudyIndexFull'], env);
console.log('word study: the index matches phase 0');
