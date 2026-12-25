/**
 * The rules .oxlintrc.json turns on by name, each shown something it must
 * refuse. A linter whose settings it cannot read, or a rule that was renamed,
 * passes everything and says nothing.
 */
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';

const ROOT = path.join(__dirname, '..');

const BAD: [rule: string, file: string, text: string][] = [
  ['no-eval', 'a.ts', "eval('1');"],
  ['no-new-func', 'a.ts', "export const f = new Function('return 1');"],
  ['no-unused-vars', 'a.ts', 'const left = 1;'],
  ['no-unused-vars', 'a.ts', "import { gone } from './b';"],
  ['no-undef', 'a.js', 'nobodyKnowsThis();'],
  ['no-self-compare', 'a.ts', 'export const f = (a: number) => a === a;'],
  ['no-dupe-keys', 'a.ts', 'export const o = { a: 1, a: 2 };'],
  ['rules-of-hooks', 'a.tsx', "import { useState } from 'react';\nexport function A(p: { x: boolean }) { if (p.x) useState(0); return null; }"],
  ['exhaustive-deps', 'a.tsx', "import { useEffect } from 'react';\nexport function A({ x }: { x: number }) { useEffect(() => { console.log(x); }, []); return null; }"],
  ['jsx-no-duplicate-props', 'a.tsx', 'export const A = () => <A x={1} x={2} />;'],
  ['no-focused-tests', 'a.test.ts', "it.only('one', () => { expect(1).toBe(1); });"],
  ['no-disabled-tests', 'a.test.ts', "it.skip('one', () => { expect(1).toBe(1); });"],
];

describe('npm run lint:errors', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'mihrab-lint-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const lint = (file: string, text: string): string => {
    writeFileSync(path.join(dir, file), text);
    const bin = path.join(ROOT, 'node_modules/oxlint/bin/oxlint');
    const args = [bin, '--quiet', '--config', path.join(ROOT, '.oxlintrc.json'), '--format', 'unix', dir];
    try {
      return execFileSync(process.execPath, args, { encoding: 'utf8', cwd: ROOT });
    } catch (e) {
      return (e as { stdout: string }).stdout;
    }
  };

  it.each(BAD)('refuses %s in %s: %s', (rule, file, text) => {
    expect(lint(file, text)).toContain(`(${rule})`);
  });

  it('has nothing to say about a file that is fine', () => {
    expect(lint('a.ts', 'export const one = 1;\n')).not.toContain('[Error');
  });
});
