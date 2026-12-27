/**
 * Mihrab Web: the browser's stand-in for the secure store is localStorage,
 * and the sync identity and trust lists are never kept there (security
 * review, Dec 2026). Mihrab Web offers no sync (a browser has no folder),
 * so nothing asks today; the store refuses anyway, as the desktop app's
 * does without a keyring.
 */
import fs from 'fs';
import path from 'path';
import { SENSITIVE_KEYS } from '../src/storage/sensitiveKeys';

const src = fs.readFileSync(path.join(__dirname, '..', 'desktop/web/webapp/bridge.js'), 'utf8');

describe("the browser's secure store", () => {
  it('names the same keys as the app', () => {
    const block = src.slice(src.indexOf('const SENSITIVE_KEYS = new Set(['), src.indexOf(']);', src.indexOf('const SENSITIVE_KEYS')));
    const listed = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
    expect(listed).toEqual([...SENSITIVE_KEYS].sort());
  });

  it('rejects a write of one, and answers a read with nothing and removes the copy', () => {
    const secure = src.slice(src.indexOf('  secure: {'), src.indexOf('    clear: async', src.indexOf('  secure: {')));
    expect(secure).toMatch(/set: async \(k, v\) => \{\s+if \(SENSITIVE_KEYS\.has\(k\)\) throw new Error\(/);
    expect(secure).toMatch(/get: async k => \{\s+try \{\s+if \(SENSITIVE_KEYS\.has\(k\)\) \{\s+localStorage\.removeItem\(SECURE \+ k\);\s+return null;/);
  });

  it('is still not asked: the browser has no sync folder, and without one there is no Devices page', () => {
    expect(src).not.toMatch(/^\s*syncFolder\s*:/m);
    const subpages = fs.readFileSync(path.join(__dirname, '..', 'src/screens/settings/subpages.tsx'), 'utf8');
    expect(subpages).toMatch(/page\.route === 'SettingsDevices' &&\s+!hasFolderPicker\(\) &&\s+Platform\.OS !== 'android'/);
  });
});
