/**
 * A module must not share its name with a data file beside it.
 *
 * Metro resolves an import without an extension through `sourceExts` in
 * order, and `json` comes before `ts`: with `daily.ts` and `daily.json` in
 * one folder, `import { dailyHadithId } from '../hadith/daily'` was given
 * the JSON. The function was `undefined` in every built app — opening the
 * Hadith tab crashed ("undefined is not a function") — while Jest, which
 * tries `ts` first, passed every test. Found on a device, 2026-12-02.
 *
 * So: no two files in `src` that differ only by an extension an import
 * could resolve to.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.join(__dirname, '..', 'src');
const RESOLVED = ['.js', '.jsx', '.json', '.ts', '.tsx'];
/** `name.ios.ts` / `name.android.ts` / `name.web.ts` are one module's platform forms, on purpose. */
const PLATFORM = /\.(ios|android|web|native|windows|macos)$/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

describe('no module is shadowed by a file of the same name', () => {
  it('in src', () => {
    const byStem = new Map<string, string[]>();
    for (const file of walk(SRC)) {
      const ext = path.extname(file);
      if (!RESOLVED.includes(ext) || file.endsWith('.d.ts')) continue;
      const stem = file.slice(0, -ext.length);
      if (PLATFORM.test(stem)) continue;
      byStem.set(stem, [...(byStem.get(stem) ?? []), ext]);
    }
    const clashes = [...byStem].filter(([, exts]) => exts.length > 1).map(([stem, exts]) => `${path.relative(SRC, stem)}{${exts.join(',')}}`);
    expect(clashes).toEqual([]);
  });

  it('the hadith of the day is the module, not its list', () => {
    expect(fs.existsSync(path.join(SRC, 'hadith', 'daily.json'))).toBe(false);
    expect(typeof require('../src/hadith/daily').dailyHadithId).toBe('function');
  });
});
