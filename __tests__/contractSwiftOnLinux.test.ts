/**
 * The Swift contract check runs on Linux in the release's checks, not on a
 * push (.github/workflows/ci.yml), and compiles every file of ios/Contract
 * but the ones scripts/contract-test-native.sh leaves out by name. A file
 * that needs an Apple framework and is not left out stops the release an hour
 * in, as LinkGuard.swift's `import Security` did at 3.0.0. Asked here, on
 * every push.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'ios', 'Contract');
const script = fs.readFileSync(path.join(ROOT, 'scripts', 'contract-test-native.sh'), 'utf8');

it('what the Linux check compiles needs nothing but Foundation', () => {
  const rule = /for f in ios\/Contract\/\*\.swift; do case "\$f" in ([^)]*)\)/.exec(script);
  expect(rule).not.toBeNull();
  const left = (rule?.[1] ?? '').split('|').map(s => s.replace('*/', ''));
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.swift'));
  for (const f of left) expect(files).toContain(f);
  const needs = files
    .filter(f => !left.includes(f))
    .flatMap(f =>
      [...fs.readFileSync(path.join(DIR, f), 'utf8').matchAll(/^import (\w+)/gm)]
        .map(m => m[1])
        .filter(m => m !== 'Foundation')
        .map(m => `${f}: ${m}`),
    );
  expect(needs).toEqual([]);
});
