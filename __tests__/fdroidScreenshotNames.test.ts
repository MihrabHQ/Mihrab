import fs from 'fs';
import path from 'path';

/*
 * F-Droid never deletes a screenshot it has published (fdroidserver#490):
 * a file renamed or dropped from fastlane/ stays on the listing beside its
 * replacement until an admin removes it by hand (fdroid/admin#377 — 2.36.0
 * needed 2_quran, 3_duas, 4_tasbih and 5_fasting removed). So these names
 * are fixed: replace an image under the same name. Adding a new name is
 * fine — add it here too, and it is fixed from then on.
 *
 * en-US also still serves those four 2.36.0 names: the cleanup request was
 * withdrawn, and they carry current panels instead (sets/fdroid-en.mjs, the
 * thirteen names in F-Droid's order), so nothing stale is left on the listing.
 */
const PUBLISHED: Record<string, string[]> = {
  phoneScreenshots: ['1_home', '2_mushaf', '3_month', '4_duas', '5_tasbih', '6_journal', '7_qibla', '8_qibla', '9_hifz'],
  tenInchScreenshots: ['1_home', '2_spread', '3_month', '4_duas', '5_journal', '6_month', '7_devices'],
};
/*
 * THE ORDER. fdroidserver lists a folder with Python's sorted() on the path
 * (update.py, ingest_screenshots_from_repo_dir), and the index, the website
 * and every client show that order: the file names alone decide where a
 * picture stands. publish.py writes panel i under the i-th name sorted that
 * way, and verify_store.py compares the pictures themselves.
 */

/** Names only some locales were ever published under: en-US's four from before 2.36.0. */
const EXTRA: Record<string, Record<string, string[]>> = {
  'en-US': { phoneScreenshots: ['2_quran', '3_duas', '4_tasbih', '5_fasting'] },
};

const BASE = path.resolve(__dirname, '../fastlane/metadata/android');

describe('F-Droid screenshot names', () => {
  const locales = fs.readdirSync(BASE).filter(l => fs.existsSync(path.join(BASE, l, 'images')));

  it.each(locales)('%s keeps every published name, and nothing unlisted', locale => {
    for (const [folder, names] of Object.entries(PUBLISHED)) {
      const dir = path.join(BASE, locale, 'images', folder);
      if (!fs.existsSync(dir)) continue;
      const have = fs.readdirSync(dir).filter(f => /\.(png|jpe?g)$/i.test(f)).sort();
      const all = [...names, ...(EXTRA[locale]?.[folder] ?? [])];
      expect(have).toEqual(all.map(n => `${n}.png`).sort());
    }
  });

  // Python's sorted() and JS's default sort agree on these ASCII names.
  const every: [string, string[]][] = [
    ...Object.entries(PUBLISHED),
    ...Object.entries(EXTRA).flatMap(([locale, folders]) =>
      Object.entries(folders).map(([folder, extra]): [string, string[]] => [`${locale} ${folder}`, [...PUBLISHED[folder], ...extra]]),
    ),
  ];

  it.each(every)('%s: sorted as F-Droid sorts them, the numbers never go back', (_where, names) => {
    const sorted = [...names].sort();
    const numbers = sorted.map(n => Number(/^(\d+)_/.exec(n)?.[1]));
    expect(numbers.every(n => Number.isInteger(n))).toBe(true);
    // '10_x' would sort before '2_x': one digit only.
    expect(sorted.every(n => /^\d_[a-z]+$/.test(n))).toBe(true);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it('publish.py writes under exactly these names, in this order', () => {
    const py = fs.readFileSync(path.resolve(__dirname, '../branding/tools/panels/publish.py'), 'utf8');
    const list = (re: RegExp) => [...(re.exec(py)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1]);
    expect(list(/'phoneScreenshots': \[([^\]]*)\]/)).toEqual(PUBLISHED.phoneScreenshots);
    expect(list(/'tenInchScreenshots': \[([^\]]*)\]/)).toEqual(PUBLISHED.tenInchScreenshots);
    const en = [...PUBLISHED.phoneScreenshots, ...EXTRA['en-US'].phoneScreenshots].sort();
    expect(list(/FDROID_EN_NAMES = \[([^\]]*)\]/)).toEqual(en);
    // One English panel per name F-Droid serves for en-US.
    const set = fs.readFileSync(path.resolve(__dirname, '../branding/tools/panels/sets/fdroid-en.mjs'), 'utf8');
    const panels = /export const panels = \[([^\]]*)\]/.exec(set)?.[1].match(/P\.\w+/g) ?? [];
    expect(panels).toHaveLength(en.length);
  });
});
