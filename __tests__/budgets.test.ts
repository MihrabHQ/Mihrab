/** The app's weight against its budgets (scripts/ci/budgets.js): what fails, and what it says. */
import fs from 'fs';
import path from 'path';

const { judge, modulesOf, parts } = require('../scripts/ci/budgets.js');
const KB = 1024;
const budget = { bytes: 1000 * KB, parts: { 'src/a.json': 400 * KB, 'src/quran/…': 100 * KB } };

it('passes a little growth', () => {
  expect(judge('bundle', { bytes: 1019 * KB, parts: {} }, budget).ok).toBe(true);
});

it('fails on a megabyte in the start, and names it', () => {
  const now = { bytes: 2024 * KB, parts: { 'src/new.json': 1000 * KB, 'src/a.json': 424 * KB, 'src/quran/…': 90 * KB } };
  const { ok, lines } = judge('bundle', now, budget);
  expect(ok).toBe(false);
  expect(lines.join('\n')).toContain('+1000 KB  src/new.json  (new)\n  +24 KB  src/a.json');
  expect(lines.join('\n')).not.toContain('src/quran');
});

it('says when there is room to give back', () => {
  const { ok, lines } = judge('web', { bytes: 900 * KB, parts: {} }, budget);
  expect(ok).toBe(true);
  expect(lines[1]).toMatch(/^Under budget/);
});

it('reads a module’s size and name off Metro’s bundle', () => {
  const bundle = ['var __BUNDLE_START_TIME__=0;', '__d((function(g,r,i,a,m,e,d){m.exports={x:1}}),0,[]);', '__d((function(g,r,i,a,m,e,d){r(d[0])}),7,[0,12]);', '__r(7);'].join('\n');
  expect(modulesOf(bundle, '0\tsrc/x.json\n7\tindex.js\n')).toEqual([
    ['src/x.json', 53],
    ['index.js', 49],
    ['(runtime)', 35],
  ]);
});

it('names a large file, and puts the small ones under their folder', () => {
  expect(parts([['src/quran/big.json', 50 * KB], ['src/quran/a/b.ts', 5 * KB], ['src/quran/c.ts', 4 * KB], ['index.js', 10]], 2)).toEqual({
    'src/quran/big.json': 50 * KB,
    'src/quran/…': 9 * KB,
    './…': 10,
  });
});

it('every budget has its reason, and is asked for in CI', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const all = JSON.parse(read('scripts/ci/budgets.json'));
  expect(Object.keys(all).sort()).toEqual(['apk', 'bundle', 'web']);
  for (const b of Object.values(all) as { why: string; bytes: number }[]) {
    expect(b.why.length).toBeGreaterThan(10);
    expect(b.bytes).toBeGreaterThan(0);
  }
  expect(read('.github/workflows/ci.yml')).toContain('node scripts/ci/budgets.js bundle');
  expect(read('.github/workflows/desktop.yml')).toContain('node scripts/ci/budgets.js web');
  expect(read('.github/workflows/native.yml')).toContain('node scripts/ci/budgets.js apk');
});
