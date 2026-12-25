/**
 * The accuracy figures merge by themselves only when nothing they claim got
 * worse (scripts/copy/figures-guard.ts, used by accuracy-figures.yml and
 * bot-merge.yml). These hold which changes go out and which wait.
 */
const { reasons } = require('../scripts/copy/figures-guard');
const record = require('../data/methods/certification.json');

type Entry = Record<string, any>;
const copy = (): Record<string, Entry> => JSON.parse(JSON.stringify(record));
const FILES = ['data/methods/certification.json', 'README.md', 'docs/index.html', 'docs/sv/index.html', 'docs/llms.txt', 'docs/sitemap.xml', 'fastlane/metadata/ios/en-US/description.txt', 'fastlane/metadata/android/en-US/full_description.txt', 'branding/store/mihrab-play-store-listing.csv'];

describe('figures guard', () => {
  it('the record as it is passes against itself', () => {
    expect(reasons(record, record, FILES)).toEqual([]);
  });

  it('a newer check date and a longer list go out (what a renewal does)', () => {
    const after = copy();
    after.turkiyetakvimi.checkedAt = '2026-12-31';
    after.turkiyetakvimi.corrections.entries += 33;
    after.turkiyetakvimi.corrections.sha256 = 'x';
    after.sweden.corrections.to = '2028-12-31';
    after.sweden.checks[0].to = '2028-12-31';
    after.sweden.checks[0].times += 1000;
    expect(reasons(record, after, FILES)).toEqual([]);
  });

  it('a time off waits', () => {
    const after = copy();
    after.sweden.checks[0].off = 1;
    expect(reasons(record, after, FILES)).toEqual([expect.stringMatching(/^sweden: 1 times off/)]);
  });

  it('an authority uncertified or gone waits', () => {
    const after = copy();
    after.morocco.certified = false;
    delete after.algeria;
    const r = reasons(record, after, FILES);
    expect(r).toContain('morocco: not certified');
    expect(r).toContain('algeria: no longer in the record');
  });

  it('a list or a check that ends sooner waits', () => {
    const after = copy();
    after.sweden.corrections.to = '2026-12-31';
    after.diyanet.checks[0].to = '2020-01-01';
    const r = reasons(record, after, FILES);
    expect(r.some((s: string) => s.startsWith('sweden: its list ends sooner'))).toBe(true);
    expect(r.some((s: string) => s.startsWith('diyanet: ') && s.includes('ends sooner'))).toBe(true);
  });

  it('a table printed every year that gets an end waits', () => {
    const before = copy();
    before.bulgaria.corrections.to = null;
    const after = copy();
    after.bulgaria.corrections.to = '2027-12-31';
    expect(reasons(before, after, FILES)).toEqual(['bulgaria: its list now ends (2027-12-31)']);
  });

  it('fewer places, a lower revision or a new authority waits', () => {
    const after = copy();
    after.sweden.places -= 1;
    after.norway.revision = 0;
    after.newland = { ...after.sweden };
    const r = reasons(record, after, FILES);
    expect(r).toEqual(expect.arrayContaining(['sweden: places 108 → 107', 'newland: new in the record']));
    expect(r.some((s: string) => s.startsWith('norway: revision'))).toBe(true);
  });

  it('a file the generators do not write waits, the copy of figures.mjs included', () => {
    expect(reasons(record, record, [...FILES, 'scripts/copy/figures.mjs', 'src/providers/x.ts'])).toEqual([
      'scripts/copy/figures.mjs: not a generated figures file',
      'src/providers/x.ts: not a generated figures file',
    ]);
  });
});
