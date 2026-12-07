/**
 * The App Store's pictures name no platform but Apple's (guideline 2.3.10,
 * which turned 2.38.3 back for one line naming Android). The every-device
 * panel says "Android phones … Windows, Linux", so it is Play's and
 * F-Droid's alone, and no caption an Apple set draws may name another.
 */
import fs from 'fs';
import path from 'path';
import { NOT_APPLE, OTHER_PLATFORM } from '../scripts/release/appstoreMetadata';

const SETS = path.join(__dirname, '../branding/tools/panels/sets');
const STRINGS = path.join(__dirname, '../branding/tools/panels/strings');
const apple = ['appstore-iphone', 'appstore-ipad', 'appstore-mac'];
const panelsOf = (set: string) =>
  (/export const panels = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(SETS, `${set}.mjs`), 'utf8'))?.[1] ?? '')
    .match(/P\.(\w+)/g)!
    .map(p => p.slice(2));

test.each(apple)('%s has no every-device panel', set => {
  expect(panelsOf(set)).not.toContain('devices');
  expect(panelsOf(set).length).toBeGreaterThanOrEqual(3);
});

test('no caption an Apple panel draws names another platform, in any language', () => {
  const ids = new Set(apple.flatMap(panelsOf).map(id => (id === 'dayIos' ? 'day' : id)));
  for (const f of fs.readdirSync(STRINGS).filter(n => n.endsWith('.json'))) {
    const s = JSON.parse(fs.readFileSync(path.join(STRINGS, f), 'utf8')) as Record<string, string>;
    for (const [key, text] of Object.entries(s)) {
      if (!ids.has(key.split('.')[0])) continue;
      expect(`${f} ${key}: ${OTHER_PLATFORM.test(text) || NOT_APPLE.test(text) ? text : ''}`).toBe(`${f} ${key}: `);
    }
  }
});
