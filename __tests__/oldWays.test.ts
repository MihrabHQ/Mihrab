/**
 * Two things are done a new way, and the files done the old way are counted:
 *
 *  - a script is TypeScript (Node runs it as it is). One in JavaScript is
 *    converted the next time it needs a change, in a commit of its own, with
 *    its output held byte for byte to the old one's;
 *  - a test that draws something draws it with `jest/render.tsx`, and looks
 *    for text and roles.
 *
 * scripts/ci/old-ways.json lists what is left. The lists only get shorter.
 */
import { execFileSync } from 'child_process';
import path from 'path';
import left from '../scripts/ci/old-ways.json';

const ROOT = path.join(__dirname, '..');
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

it('no new script is JavaScript', () => {
  const now = git('ls-files', 'scripts', 'tools', 'desktop/scripts').filter(f => /\.(js|mjs|cjs)$/.test(f));
  expect(now.sort()).toEqual([...left.javascript].sort());
});

it('no new test draws with react-test-renderer', () => {
  const now = git('grep', '-lE', "(from |require\\()'react-test-renderer'", '--', '__tests__').filter(f => /\.tsx?$/.test(f));
  expect(now.sort()).toEqual([...left.reactTestRenderer].sort());
});
