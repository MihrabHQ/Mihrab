#!/usr/bin/env node
/**
 * A check of TypeScript's that this code was not written under, counted
 * folder by folder (strict.json) so that it can only go down:
 * noUncheckedIndexedAccess, by which `list[i]` may be nothing.
 * (exactOptionalPropertyTypes was tried and left out: with the texts' keys
 * typed it takes the compiler minutes.)
 *
 *   node scripts/ci/strict.ts           fails where a folder has more than it had
 *   node scripts/ci/strict.ts --write   after mending some: the new counts
 *   node scripts/ci/strict.ts --list src/hijri     what is left there
 *
 * Mend one for what the missing value means, never with `!`: the case it hides
 * is the one the check is there to find. The copies of mihrab-methods'
 * calculations are left out; they are mended there.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const KEPT = path.join(import.meta.dirname, 'strict.json');
const RULES = ['noUncheckedIndexedAccess'];
const COPIED = /^src\/providers\/\w+Method\.ts|^src\/providers\/preciseSun\.ts|^src\/hijri\/feedReader\.ts/;

/** tsc's lines → `{ 'src/hijri': 12 }`, the copies left out. */
function count(output: string) {
  const out: any = {};
  for (const line of output.split('\n')) {
    const file = /^(\S+?)\(\d+,\d+\): error TS/.exec(line)?.[1];
    if (!file || COPIED.test(file)) continue;
    const folder = file.startsWith('src/') && file.split('/').length > 2 ? file.split('/').slice(0, 2).join('/') : 'the rest';
    out[folder] = (out[folder] ?? 0) + 1;
  }
  return out;
}

/** The folders with more than they had, in words. */
const risen = (was: { [x: string]: any; }, now: { [x: string]: any; }) =>
  Object.keys(now)
    .filter(f => now[f] > (was[f] ?? 0))
    .map(f => `${f}: ${was[f] ?? 0} → ${now[f]}`);

export { count, risen, RULES };

if (process.argv[1] === import.meta.filename) {
  const tsc = path.join(ROOT, 'node_modules/typescript7/bin/tsc');
  const listed = process.argv.indexOf('--list');
  const now: any = {};
  for (const rule of RULES) {
    const r = spawnSync(process.execPath, [tsc, '--noEmit', '--pretty', 'false', '-p', 'tsconfig.app.json', `--${rule}`, 'true'], {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28,
    });
    if (listed >= 0) {
      console.log(r.stdout.split('\n').filter(l => l.startsWith(process.argv[listed + 1])).join('\n'));
      continue;
    }
    now[rule] = count(r.stdout);
  }
  if (listed >= 0) process.exit(0);
  const sorted = (o: ArrayLike<unknown> | { [s: string]: unknown; }) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  if (process.argv.includes('--write')) {
    fs.writeFileSync(KEPT, `${JSON.stringify(Object.fromEntries(RULES.map(r => [r, sorted(now[r])])), null, 2)}\n`);
  }
  const was = JSON.parse(fs.readFileSync(KEPT, 'utf8'));
  let bad = false;
  for (const rule of RULES) {
    const total = Object.values(now[rule]).reduce((a, b: any) => a + b, 0);
    const up = risen(was[rule], now[rule]);
    console.log(`${rule}: ${total} left${up.length ? `, and more than before in\n  ${up.join('\n  ')}` : ''}`);
    bad ||= up.length > 0;
  }
  if (bad) {
    console.error('Mend the new ones: node scripts/ci/strict.ts --list <folder>');
    process.exit(1);
  }
}
