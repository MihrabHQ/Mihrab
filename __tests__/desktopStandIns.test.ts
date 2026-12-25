/**
 * The desktop's stand-ins for the native modules are checked against the
 * phones' definitions by TypeScript (desktop/web/native/standsFor.ts). This
 * holds what the types cannot: that every one of them goes through that check.
 */
import { readFileSync } from 'fs';
import path from 'path';

const install = readFileSync(path.join(__dirname, '../desktop/web/native/install.ts'), 'utf8');

it('every module that is installed is held to a definition', () => {
  const block = install.slice(install.indexOf('Object.assign(NativeModules'));
  const names = [...block.matchAll(/\b([A-Z]\w+): (\S+)/g)];
  expect(names.length).toBeGreaterThanOrEqual(12);
  for (const [, name, value] of names) expect(`${name}: ${value}`).toMatch(/: standsFor</);
  // I18nManager is React Native's own, with no definition here.
  expect(block.match(/^  \w+,$/gm)).toEqual(['  I18nManager,']);
});

it('preflight and the Desktop workflow read it', () => {
  const root = path.join(__dirname, '..');
  expect(JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.preflight).toContain('scripts/ci/desktop-types.mts');
  expect(readFileSync(path.join(root, '.github/workflows/desktop.yml'), 'utf8')).toContain('scripts/ci/desktop-types.mts');
});
