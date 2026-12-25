/**
 * Two things are done a new way:
 *
 *  - a script is TypeScript (Node runs it as it is; `npm run typecheck`
 *    reads them all). The one that is not is a copy: mihrab-methods'
 *    figures.mjs, brought in by scripts/copy/sync-certification.ts;
 *  - a test that draws something draws it with `jest/render.tsx`, and looks
 *    for text and roles.
 *
 * scripts/ci/old-ways.json lists the tests that are left. It only gets shorter.
 */
import { execFileSync } from 'child_process';
import path from 'path';
import left from '../scripts/ci/old-ways.json';

const ROOT = path.join(__dirname, '..');
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

it('no script is JavaScript', () => {
  const now = git('ls-files', 'scripts', 'tools', 'desktop/scripts').filter(f => /\.(js|mjs|cjs)$/.test(f));
  expect(now).toEqual(['scripts/copy/figures.mjs']);
});

it('no new test draws with react-test-renderer', () => {
  const now = git('grep', '-lE', "(from |require\\()'react-test-renderer'", '--', '__tests__').filter(f => /\.tsx?$/.test(f));
  expect(now.sort()).toEqual([...left.reactTestRenderer].sort());
});
