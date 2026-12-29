#!/usr/bin/env node
/**
 * How much of the parts nobody may get wrong the tests run through, held to
 * what it was (coverage.json): prayer times, their providers, the Hijri
 * calendar, notifications and sync. A fall of more than half a point fails
 * the nightly run. It says nothing of how good a test is, only that the code
 * is no longer reached by any.
 *
 *   TZ=Europe/Stockholm npx jest --ci --silent --coverage --coverageReporters=json $(node scripts/ci/coverage.ts --from)
 *   node scripts/ci/coverage.ts                 check against coverage.json
 *   node scripts/ci/coverage.ts --write "<why>" set the floor to what it is now
 *
 * Reads coverage/coverage-final.json, or one from each part of a suite run in
 * parts (coverage/<any>/coverage-final.json, as nightly.yml does), added up.
 */
import fs from 'fs';
import path from 'path';
import istanbul from 'istanbul-lib-coverage';

const ROOT = path.join(import.meta.dirname, '..', '..');
const FLOOR = path.join(import.meta.dirname, 'coverage.json');
const PARTS = ['prayer', 'providers', 'hijri', 'notifications', 'sync'];
const SLACK = 0.5;

/** `summary` is Istanbul's json-summary: a file's path → its covered and total. */
function byPart(summary: { [s: string]: unknown; } | ArrayLike<unknown>, root = ROOT) {
  const out: any = {};
  for (const part of PARTS) {
    const sum: any = { lines: [0, 0], branches: [0, 0] };
    for (const [file, c] of Object.entries<any>(summary)) {
      if (!path.relative(root, file).startsWith(`src/${part}/`)) continue;
      for (const k of Object.keys(sum)) {
        sum[k][0] += c[k].covered;
        sum[k][1] += c[k].total;
      }
    }
    const pct = ([a, b]: any) => (b === 0 ? 0 : Math.round((10000 * a) / b) / 100);
    out[part] = { lines: pct(sum.lines), branches: pct(sum.branches) };
  }
  return out;
}

/** The parts of a suite run in parts, as one. */
function together(dir: string) {
  const map = istanbul.createCoverageMap({});
  const files = [dir, ...fs.readdirSync(dir).map(d => path.join(dir, d))].map(d => path.join(d, 'coverage-final.json')).filter(f => fs.existsSync(f));
  if (!files.length) throw new Error(`no coverage-final.json under ${dir}`);
  for (const f of files) map.merge(JSON.parse(fs.readFileSync(f, 'utf8')));
  return Object.fromEntries(map.files().map(f => [f, map.fileCoverageFor(f).toSummary().toJSON()]));
}

/** What fell by more than the slack, in words. */
function fallen(floor: { [s: string]: unknown; } | ArrayLike<unknown>, now: { [x: string]: { [x: string]: any; }; }) {
  return Object.entries<any>(floor).flatMap(([part, was]) =>
    Object.keys(was)
      .filter(k => (now[part]?.[k] ?? 0) < was[k] - SLACK)
      .map(k => `src/${part}: ${k} ${was[k]} % → ${now[part]?.[k] ?? 0} %`),
  );
}

export { byPart, fallen, together, PARTS, SLACK };

if (process.argv[1] === import.meta.filename) {
  if (process.argv.includes('--from')) {
    console.log(PARTS.map(p => `--collectCoverageFrom=src/${p}/**/*.ts`).join(' '));
    process.exit(0);
  }
  const now = byPart(together(path.join(ROOT, 'coverage')));
  const w = process.argv.indexOf('--write');
  if (w >= 0) {
    const why = process.argv[w + 1];
    if (!why) throw new Error('--write needs the reason');
    fs.writeFileSync(FLOOR, `${JSON.stringify({ why, parts: now }, null, 2)}\n`);
  }
  console.table(now);
  const down = fallen(JSON.parse(fs.readFileSync(FLOOR, 'utf8')).parts, now);
  if (down.length) {
    console.error(`Less of these is run by the tests than before:\n  ${down.join('\n  ')}\nTest what is new, or: node scripts/ci/coverage.ts --write "<why>"`);
    process.exit(1);
  }
}
