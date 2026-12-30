/**
 * A `flexBasis` that changes while a view is up is not taken: Yoga keeps the
 * basis it first worked out (React Native's layout marks the view as changed
 * without clearing it). The Quran page's list of surahs had one, and in a
 * window made wide enough for two columns it had no width at all
 * (30 December 2026). A width is taken every time.
 *
 * One in per cent is worked out as well, of the window it was first drawn in:
 * the hadith's topics stood in one column in a Mac window tiled wider.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

test('no flexBasis is worked out while running: a width is', () => {
  const found = files(join(__dirname, '..', 'src')).flatMap(f =>
    [...readFileSync(f, 'utf8').matchAll(/flexBasis:\s*([^,}\n]+)/g)].filter(m => !/^(\d+$|'auto')/.test((m[1] ?? '').trim())).map(m => `${f}: ${m[0]}`),
  );
  expect(found).toEqual([]);
});
