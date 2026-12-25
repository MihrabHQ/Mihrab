#!/usr/bin/env node
/**
 * noUncheckedIndexedAccess over the app: `list[i]` may be nothing, and the
 * code says what that means. Not an option in tsconfig.app.json, because two
 * kinds of file are let off and TypeScript has no way to say so:
 *
 *  - the copies of mihrab-methods' calculations (mended there);
 *  - `TABLES` below.
 *
 *   node scripts/ci/strict.ts        what is left to mend, and fails if any is
 *
 * Mend one for what the missing value means (`?? ''`, `return null`), or with
 * `sure()` (src/utils/sure.ts) where the lines before it have made certain,
 * never with `!`: that hides the case the check is there to find.
 */
import { spawnSync } from 'child_process';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const COPIED = /^src\/providers\/\w+Method\.ts|^src\/providers\/preciseSun\.ts|^src\/hijri\/feedReader\.ts/;
/**
 * Arithmetic over tables whose size the lines above it set (a hash, a point
 * in a polygon, the recogniser's lattice), where every read is `list[i + 1]`
 * inside a loop over that very list, dozens to a file, in code that has to be
 * quick. Known answers in the tests hold each of them, and nothing here
 * decides a time, a text or what a reader has kept. The list does not grow.
 */
export const TABLES = [
  'src/daily/card/fit.ts',
  'src/daily/card/pngAltText.ts',
  'src/quran/recite/fbank.ts',
  'src/quran/recite/follow.ts',
  'src/quran/recite/forced.ts',
  'src/share/pngToPdf.ts',
  'src/sync/qr.ts',
  'src/sync/secureRandom.ts',
  'src/utils/countryAt.ts',
  'src/utils/sha256.ts',
];

/** tsc's lines that are ours to mend. */
export const toMend = (output: string): string[] =>
  output.split('\n').filter(line => {
    const file = /^(\S+?)\(\d+,\d+\): error TS/.exec(line)?.[1];
    return file !== undefined && !COPIED.test(file) && !TABLES.includes(file);
  });

if (process.argv[1] === import.meta.filename) {
  const tsc = path.join(ROOT, 'node_modules/typescript7/bin/tsc');
  const r = spawnSync(process.execPath, [tsc, '--noEmit', '--pretty', 'false', '-p', 'tsconfig.app.json', '--noUncheckedIndexedAccess', 'true'], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28,
  });
  // Nothing at all, not even from the files let off, is a compiler that did not run.
  if (!r.stdout.includes('error TS')) {
    console.error(`the check did not run: ${r.stderr || r.error || `tsc ended with ${r.status}`}`);
    process.exit(1);
  }
  const left = toMend(r.stdout);
  if (left.length) {
    console.error(`${left.join('\n')}\n${left.length} to mend: scripts/ci/strict.ts says how`);
    process.exit(1);
  }
  console.log('✓ every list[i] says what a missing one means');
}
