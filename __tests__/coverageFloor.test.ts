/** The nightly floor under what the tests run through (scripts/ci/coverage.ts). */
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const { byPart, fallen, together, PARTS, SLACK } = require('../scripts/ci/coverage.ts');
const floor = require('../scripts/ci/coverage.json');

const file = (covered: number, total: number) => ({ lines: { covered, total }, branches: { covered, total } });

it('adds a folder up by its lines, not by its files', () => {
  const root = '/r';
  const now = byPart({ '/r/src/prayer/a.ts': file(1, 1), '/r/src/prayer/deep/b.ts': file(0, 9), '/r/src/screens/x.tsx': file(0, 100) }, root);
  expect(now.prayer).toEqual({ lines: 10, branches: 10 });
});

it('adds the parts of a suite together: a line is run when any part ran it', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cov-'));
  const at = (line: number) => ({ start: { line, column: 0 }, end: { line, column: 9 } });
  [[1, 0], [0, 1]].forEach(([a, b], i) => {
    mkdirSync(path.join(dir, `coverage-${i}`));
    const f = { path: '/r/src/prayer/a.ts', statementMap: { 0: at(1), 1: at(2), 2: at(3) }, s: { 0: a, 1: b, 2: 0 }, fnMap: {}, f: {}, branchMap: {}, b: {} };
    writeFileSync(path.join(dir, `coverage-${i}`, 'coverage-final.json'), JSON.stringify({ [f.path]: f }));
  });
  expect(together(dir)['/r/src/prayer/a.ts'].lines).toMatchObject({ total: 3, covered: 2 });
});

it('lets half a point go, and says what fell by more', () => {
  const was = { prayer: { lines: 90, branches: 80 } };
  expect(fallen(was, { prayer: { lines: 90 - SLACK, branches: 81 } })).toEqual([]);
  expect(fallen(was, { prayer: { lines: 89.4, branches: 80 } })).toEqual(['src/prayer: lines 90 % → 89.4 %']);
  expect(fallen(was, {})).toHaveLength(2);
});

it('has a floor for each part, each a folder of src/', () => {
  expect(Object.keys(floor.parts)).toEqual(PARTS);
  for (const p of PARTS) expect(require('fs').existsSync(path.join(__dirname, '..', 'src', p))).toBe(true);
});
