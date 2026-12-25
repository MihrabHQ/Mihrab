#!/usr/bin/env node
/**
 * How much of the parts nobody may get wrong the tests run through, held to
 * what it was (coverage.json): prayer times, their providers, the Hijri
 * calendar, notifications and sync. A fall of more than half a point fails
 * the nightly run. It says nothing of how good a test is, only that the code
 * is no longer reached by any.
 *
 *   npx jest --ci --silent --coverage --coverageReporters=json-summary $(node scripts/ci/coverage.js --from)
 *   node scripts/ci/coverage.js                 check against coverage.json
 *   node scripts/ci/coverage.js --write "<why>" set the floor to what it is now
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const FLOOR = path.join(__dirname, 'coverage.json');
const PARTS = ['prayer', 'providers', 'hijri', 'notifications', 'sync'];
const SLACK = 0.5;

/** `summary` is Istanbul's json-summary: a file's path → its covered and total. */
function byPart(summary, root = ROOT) {
  const out = {};
  for (const part of PARTS) {
    const sum = { lines: [0, 0], branches: [0, 0] };
    for (const [file, c] of Object.entries(summary)) {
      if (!path.relative(root, file).startsWith(`src/${part}/`)) continue;
      for (const k of Object.keys(sum)) {
        sum[k][0] += c[k].covered;
        sum[k][1] += c[k].total;
      }
    }
    const pct = ([a, b]) => (b === 0 ? 0 : Math.round((10000 * a) / b) / 100);
    out[part] = { lines: pct(sum.lines), branches: pct(sum.branches) };
  }
  return out;
}

/** What fell by more than the slack, in words. */
function fallen(floor, now) {
  return Object.entries(floor).flatMap(([part, was]) =>
    Object.keys(was)
      .filter(k => (now[part]?.[k] ?? 0) < was[k] - SLACK)
      .map(k => `src/${part}: ${k} ${was[k]} % → ${now[part]?.[k] ?? 0} %`),
  );
}

module.exports = { byPart, fallen, PARTS, SLACK };

if (require.main === module) {
  if (process.argv.includes('--from')) {
    console.log(PARTS.map(p => `--collectCoverageFrom=src/${p}/**/*.ts`).join(' '));
    process.exit(0);
  }
  const now = byPart(JSON.parse(fs.readFileSync(path.join(ROOT, 'coverage', 'coverage-summary.json'), 'utf8')));
  const w = process.argv.indexOf('--write');
  if (w >= 0) {
    const why = process.argv[w + 1];
    if (!why) throw new Error('--write needs the reason');
    fs.writeFileSync(FLOOR, `${JSON.stringify({ why, parts: now }, null, 2)}\n`);
  }
  console.table(now);
  const down = fallen(JSON.parse(fs.readFileSync(FLOOR, 'utf8')).parts, now);
  if (down.length) {
    console.error(`Less of these is run by the tests than before:\n  ${down.join('\n  ')}\nTest what is new, or: node scripts/ci/coverage.js --write "<why>"`);
    process.exit(1);
  }
}
