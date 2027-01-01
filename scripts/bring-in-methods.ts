#!/usr/bin/env node
/**
 * Brings mihrab-methods' methods, lists, places and figures into the app, in one command.
 *
 *   npm run methods:bring-in                       # from ../mihrab-methods, which must be at its main
 *   npm run methods:bring-in -- <tree> [--check]   # then the whole preflight too
 *
 * What `.github/workflows/methods-sync.yml` does for a pull request, and what it leaves to a
 * person: the copies and their revisions, the lists' summaries, the native methods compared at
 * every place and day, the figures the site and the stores quote, and the provider matrix's
 * expected instants — each that moved is printed, with the minutes, to be read before the commit.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
process.chdir(ROOT);
const args = process.argv.slice(2);
const tree = path.resolve(args.find(a => !a.startsWith('--')) ?? '../mihrab-methods');
const GOLDEN = '__tests__/fixtures/providerMatrixInstants.json';
const REVISIONS = 'src/providers/methodRevisions.ts';

function run(cmd: string, a: string[], env: Record<string, string> = {}): void {
  console.log(`\n$ ${cmd} ${a.join(' ')}`);
  const e = { ...process.env, NODE_NO_WARNINGS: '1', ...env } as NodeJS.ProcessEnv;
  delete e.NODE_ENV;
  if (spawnSync(cmd, a, { stdio: 'inherit', env: e }).status !== 0) throw new Error(`${cmd} ${a.join(' ')} failed`);
}
const git = (dir: string, ...a: string[]): string => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();

git(tree, 'fetch', '-q', 'origin', 'main');
const [have, want] = [git(tree, 'rev-parse', 'HEAD'), git(tree, 'rev-parse', 'origin/main')];
if (have !== want) throw new Error(`${tree} is at ${have.slice(0, 7)}, its main at ${want.slice(0, 7)}: only what is live is brought in (git -C ${tree} switch main && git -C ${tree} pull)`);

// the revisions, as the live certification has them
const cert = JSON.parse(fs.readFileSync(path.join(tree, 'certification.json'), 'utf8')) as Record<string, { revision?: number }>;
const moved: string[] = [];
let text = fs.readFileSync(REVISIONS, 'utf8');
for (const [a, { revision }] of Object.entries(cert)) {
  text = text.replace(new RegExp(`^(\\s+${a}:\\s*)(\\d+)(,)`, 'm'), (m: string, pre: string, old: string, post: string) => {
    if (revision === undefined || Number(old) === revision) return m;
    moved.push(`${a} ${old} → ${revision}`);
    return `${pre}${revision}${post}`;
  });
}
fs.writeFileSync(REVISIONS, text);

const lists = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'bring-in-')), 'old');
fs.mkdirSync(lists);
for (const f of fs.readdirSync('src/providers/data').filter(f => f.endsWith('Corrections.json'))) fs.copyFileSync(`src/providers/data/${f}`, path.join(lists, f));
const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8')) as Record<string, unknown>;

run('node', ['scripts/sync-methods.ts', tree]);
run('node', ['scripts/build-corrections-summaries.ts']);
if (!fs.existsSync(path.join(tree, 'node_modules'))) run('npm', ['--prefix', tree, 'ci', '--no-audit', '--ignore-scripts']);
run('npm', ['--prefix', tree, 'run', '--silent', 'embed']);
run('node', ['scripts/ci/native-days.ts', tree]);
run('node', ['scripts/copy/sync-certification.ts', tree]);
run('node', ['scripts/build-site.ts']);
run('node', ['scripts/build-copy.ts']);
run('npx', ['jest', '--ci', '--silent', '__tests__/providerMatrix.test.ts'], { TZ: 'UTC', MATRIX_WRITE_GOLDEN: '1' });

const now = JSON.parse(fs.readFileSync(GOLDEN, 'utf8')) as Record<string, unknown>;
const changed = [...new Set([...Object.keys(golden), ...Object.keys(now)])].filter(k => JSON.stringify(golden[k]) !== JSON.stringify(now[k]));
console.log(`\nRevisions: ${moved.join(', ') || 'none moved'}.`);
if (changed.length) {
  console.log(`The provider matrix moved at ${changed.length} of its days. Read each against the authority's table before you commit:`);
  for (const k of changed.slice(0, 60)) console.log(`  ${k}\n    was ${JSON.stringify(golden[k])}\n    now ${JSON.stringify(now[k])}`);
} else console.log('The provider matrix stands.');
if (moved.length) console.log('CHANGELOG.md, "Unreleased": a line for the reader, saying who is affected and what moves for them.');
if (args.includes('--check')) run('npm', ['run', 'preflight']);
else console.log('Then: npm run preflight, and commit.');
