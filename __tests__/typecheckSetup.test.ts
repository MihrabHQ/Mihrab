/**
 * The type check is TypeScript 7's, over three configurations: everything
 * together, the app alone (no Jest and no Node names in it, which a phone
 * has not), and the release tool. `typescript` itself stays at 5 for
 * ESLint, which needs the older interface. Both packages offer a `tsc`, and
 * which one npm puts first is not the same on every machine, so the script
 * names the one it means.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

it('the type check is TypeScript 7’s, every part of it', () => {
  const typecheck = JSON.parse(read('package.json')).scripts.typecheck as string;
  const parts = typecheck.split(' && ');
  for (const p of parts) expect(p).toMatch(/^node node_modules\/typescript7\/bin\/tsc /);
  const v = execFileSync(process.execPath, [path.join(root, 'node_modules/typescript7/bin/tsc'), '--version'], { encoding: 'utf8' });
  expect(v).toMatch(/^Version 7\./);
});

it('the app is checked without the tests’ types, here and in CI', () => {
  expect(read('tsconfig.app.json')).toMatch(/"types": \[\]/);
  const typecheck = JSON.parse(read('package.json')).scripts.typecheck as string;
  for (const p of ['tsc --noEmit && ', '-p tsconfig.app.json', '-p scripts/release']) expect(typecheck).toContain(p);
  expect(JSON.parse(read('package.json')).scripts.preflight).toMatch(/^npm run typecheck && /);
  expect(read('.github/workflows/ci.yml')).toContain('npm run typecheck');
});
