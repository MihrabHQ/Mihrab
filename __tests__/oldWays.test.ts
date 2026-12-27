/**
 * Two things are done a new way:
 *
 *  - a script is TypeScript (Node runs it as it is; `npm run typecheck`
 *    reads them all). The one that is not is a copy: mihrab-methods'
 *    figures.mjs, brought in by scripts/copy/sync-certification.ts;
 *  - a test draws with `test-renderer`, through Testing Library
 *    (`jest/render.tsx`: text, role and label) or, where it looks at what a
 *    component was handed, through `jest/tree.tsx`. react-test-renderer is
 *    not kept up by React any more, and is not in the project.
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

it('no script is JavaScript', () => {
  const now = git('ls-files', 'scripts', 'tools', 'desktop/scripts').filter(f => /\.(js|mjs|cjs)$/.test(f));
  expect(now).toEqual(['scripts/copy/figures.mjs']);
});

it('nothing draws with the renderer React has retired', () => {
  const now = git('ls-files', '__tests__', 'jest', 'jest.setup.js', 'tools')
    .filter(f => /\.[jt]sx?$/.test(f))
    .filter(f => /(?:from |require\(|import\()'react-test-renderer'/.test(readFileSync(path.join(ROOT, f), 'utf8')));
  expect(now).toEqual([]);
});
