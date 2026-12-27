#!/usr/bin/env node
/**
 * What the app weighs, held to what it weighed when somebody last agreed to it.
 *
 *   node scripts/ci/budgets.ts bundle            the phones' JavaScript (Metro, minified)
 *   node scripts/ci/budgets.ts web               a first visit to Mihrab Web, gzipped
 *                                                (after `npx rspack build --mode production --env web` in desktop/)
 *   node scripts/ci/budgets.ts apk <file.apk>    F-Droid's app, arm64
 *   … --write "<why>"                            take today's figure as the budget
 *
 * A figure more than 2 % over its budget (scripts/ci/budgets.json) fails, and
 * the message names the parts that grew. Growing on purpose is a change to
 * that file, with a reason in it, that a person reads in the same commit.
 *
 * Under a budget by more than 2 % says so too, without failing: take the
 * lower figure, or the room is used up unseen.
 */

import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';

const ROOT = path.join(import.meta.dirname, '..', '..');
const FILE = path.join(import.meta.dirname, 'budgets.json');
const SLACK = 0.02;
/** A part this large is named by itself; smaller ones go under their folder. */
const PART_MIN = 20 * 1024;

const kb = (n: any) => `${(n / 1024).toFixed(0)} KB`;

/** Large files by name, the rest by their first folders. */
function parts(files: any[][], folderDepth: number) {
  const out: any = {};
  for (const [name, bytes] of files) {
    const key = bytes >= PART_MIN ? name : `${name.split('/').slice(0, Math.min(folderDepth, name.split('/').length - 1)).join('/') || '.'}/…`;
    out[key] = (out[key] ?? 0) + bytes;
  }
  return Object.fromEntries(Object.entries(out).sort((a: any, b: any) => b[1] - a[1]));
}

/** Metro's bundle writes a module to a line; the ids are named by metro.config.js's trace map. */
function modulesOf(bundle: string, map: any) {
  const names = new Map(map.trim().split('\n').map((l: any) => l.split('\t')));
  const files = [];
  let other = 0;
  for (const line of bundle.split('\n')) {
    const id = line.startsWith('__d(') ? /,(\d+)(?:,\[[^\]]*\])?(?:,"[^"]*")?\);?$/.exec(line)?.[1] : undefined;
    if (id && names.has(id)) files.push([names.get(id), Buffer.byteLength(line)]);
    else other += Buffer.byteLength(line);
  }
  files.push(['(runtime)', other]);
  return files;
}

const measure: any = {
  bundle() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'budget-'));
    const out = path.join(dir, 'app.js');
    const map = path.join(dir, 'modules.tsv');
    const env: any = { ...process.env, MIHRAB_TRACE_MAP: map };
    delete env.NODE_ENV;
    execFileSync(
      process.execPath,
      [path.join(ROOT, 'node_modules/react-native/cli.js'), 'bundle', '--platform', 'android', '--dev', 'false', '--entry-file', 'index.js', '--bundle-output', out, '--reset-cache',
        // Hermes' own profile, the command's default since 0.89, leaves the code as it is and one module over many lines.
        '--unstable-transform-profile', 'default'],
      { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const files = modulesOf(fs.readFileSync(out, 'utf8'), fs.readFileSync(map, 'utf8'));
    fs.rmSync(dir, { recursive: true, force: true });
    return { bytes: files.reduce((n, f: any) => n + f[1], 0), parts: parts(files, 2) };
  },
  web() {
    const dir = path.join(ROOT, 'desktop/build/web');
    // The start, as the service worker keeps it (desktop/sw-plugin.js).
    const shell: any = JSON.parse(/SHELL ?= ?(\[[^\]]*\])/.exec(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'))![1]);
    const every: any = /EVERY_START = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT, 'desktop/web/lazyData.js'), 'utf8'))![1].match(/[\w-]+/g);
    const tables = fs.readdirSync(path.join(dir, 'data')).filter(f => every.includes(f.replace(/\.[0-9a-f]{8}\.json$/, '')));
    const files = [...shell, ...tables.map(t => `data/${t}`)].map(f => [
      f.replace(/^[\w~-]+\.app\.[0-9a-f]{8}\.js$/, 'app pieces').replace(/\.[0-9a-f]{8}\./, '.'),
      zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length,
    ]);
    return { bytes: files.reduce((n, f) => n + f[1], 0), parts: parts(files, 1) };
  },
  apk(file: any) {
    const files: any = execFileSync('unzip', ['-v', file], { encoding: 'utf8', maxBuffer: 64 << 20 })
      .split('\n')
      .map(l => /^\s*\d+\s+\S+\s+(\d+)\s+\S+\s+\S+\s+\S+\s+[0-9a-f]{8}\s+(.+)$/.exec(l))
      .filter(Boolean)
      // R8 names the resources anew at every build; they are counted together.
      .map((m: any) => [m[2].startsWith('res/') ? 'res/' : m[2], Number(m[1])]);
    return { bytes: fs.statSync(file).size, parts: parts(files, 2) };
  },
};

/** What to say of a figure against its budget: `ok`, and lines. */
function judge(name: string, now: { bytes: number; parts: { [s: string]: unknown; } | ArrayLike<unknown>; }, budget: { bytes: number; parts: { [x: string]: any; }; }) {
  const over = now.bytes / budget.bytes - 1;
  const lines = [`${name}: ${kb(now.bytes)}, budget ${kb(budget.bytes)} (${over >= 0 ? '+' : ''}${(over * 100).toFixed(1)} %)`];
  if (over > SLACK) {
    const grown = Object.entries(now.parts)
      .map(([p, b]: any) => [p, b - (budget.parts[p] ?? 0), !(p in budget.parts)])
      .filter((g) => g[1] > 0)
      .sort((a: any, b: any) => b[1] - a[1])
      .slice(0, 8);
    lines.push('What grew:', ...grown.map(([p, by, fresh]) => `  +${kb(by)}  ${p}${fresh ? '  (new)' : ''}`));
    lines.push(`On purpose? node scripts/ci/budgets.ts ${name} … --write "<why>", and commit scripts/ci/budgets.json.`);
  } else if (over < -SLACK) {
    lines.push('Under budget: take the lower figure with --write, so the room is not used up unseen.');
  }
  return { ok: over <= SLACK, lines };
}

export { judge, modulesOf, parts, measure };

if (process.argv[1] === import.meta.filename) {
  const [name, ...rest] = process.argv.slice(2);
  if (!measure[name]) {
    console.error('usage: budgets.ts bundle | web | apk <file> [--write "<why>"]');
    process.exit(2);
  }
  const at = rest.indexOf('--write');
  const now = measure[name](rest[0]);
  const all = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (at >= 0) {
    if (!rest[at + 1]) throw new Error('--write takes the reason');
    all[name] = { bytes: now.bytes, why: rest[at + 1], parts: now.parts };
    fs.writeFileSync(FILE, `${JSON.stringify(all, null, 1)}\n`);
    console.log(`${name}: ${kb(now.bytes)} is the budget now`);
  } else {
    const { ok, lines } = judge(name, now, all[name]);
    console.log(lines.join('\n'));
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n\n')}\n`);
    process.exit(ok ? 0 : 1);
  }
}
