/**
 * No test says which revision a method is at. The copies come with their
 * revision (`scripts/sync-methods.ts`, which refuses a mismatch), and a test
 * that names it fails on every new one without having found anything: the
 * Methods sync's pull request could then never pass by itself.
 */
import fs from 'fs';
import path from 'path';

it('no test pins a method to a revision', () => {
  const pinned: string[] = [];
  for (const f of fs.readdirSync(__dirname).filter(f => /\.test\.tsx?$/.test(f))) {
    // the method packs' own tests put the build on a revision themselves, by a mock
    const s = fs.readFileSync(path.join(__dirname, f), 'utf8');
    if (/jest\.mock\('[^']*methodRevisions'/.test(s)) continue;
    if (/METHOD_REVISION(\.\w+|\[[^\]]+\])\)?\)\.toBe\(\d/.test(s)) pinned.push(f);
  }
  expect(pinned).toEqual([]);
});
