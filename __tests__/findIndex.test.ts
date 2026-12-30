/**
 * Find in Mihrab (src/screens/find): that what it lists is there, says something in
 * every language, and that people's own words for a thing lead to it.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { buildFindIndex, FIND_FEATURES, FIND_SECTIONS, FIND_SETTINGS, findIn } from '../src/screens/find/findIndex';
import { SETTINGS_STACK_PAGES } from '../src/screens/settings/subpages';

const DIR = join(__dirname, '..', 'src', 'i18n', 'locales');
const locales = Object.fromEntries(
  readdirSync(DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Record<string, unknown>]),
);
const said = (lang: string, key: string): string | undefined => {
  const v = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], locales[lang]);
  return typeof v === 'string' ? v : undefined;
};
const index = (lang: string) => buildFindIndex(key => said(lang, key) ?? key, lang);
const first = (lang: string, q: string) => findIn(index(lang), q)[0]?.id;

describe('the features', () => {
  it('are each named and described in every language', () => {
    for (const lang of Object.keys(locales)) {
      for (const f of FIND_FEATURES) {
        expect([lang, f.id, typeof said(lang, f.title)]).toEqual([lang, f.id, 'string']);
        expect([lang, f.id, typeof said(lang, f.blurb)]).toEqual([lang, f.id, 'string']);
      }
    }
  });

  it('are each in a section, once, and every section has some', () => {
    expect(new Set(FIND_FEATURES.map(f => f.id)).size).toBe(FIND_FEATURES.length);
    for (const s of FIND_SECTIONS) expect(FIND_FEATURES.some(f => f.section === s.id)).toBe(true);
  });

  it('lead to pages this device has', () => {
    const pages = new Set(SETTINGS_STACK_PAGES.map(p => p.route as string));
    for (const f of FIND_FEATURES) {
      if ('screen' in f.to && f.to.screen.startsWith('Settings')) expect(pages).toContain(f.to.screen);
    }
    for (const s of FIND_SETTINGS) expect(typeof said('en', s.title)).toBe('string');
  });
});

describe('the words people use', () => {
  it.each([
    ['azan', 'f:sounds'],
    ['memorize', 'f:hifz'],
    ['mecca', 'f:qibla'],
    ['reciter', 'f:tilawah'],
    ['dark mode', 'f:look'],
    ['warsh', 'f:riwayat'],
    ['kahf', 'q:18'],
    ['al kahf', 'q:18'],
    ['112', 'q:112'],
    ['menstruation', 'f:excused'],
    ['calculation method', 's:SettingsPrayerTimes:settings.methodModalTitle'],
  ])('"%s" finds %s first', (q, id) => expect(first('en', q)).toBe(id));

  it('and in Arabic, with or without its marks', () => {
    expect(first('ar', 'القبلة')).toBe('f:qibla');
    expect(findIn(index('ar'), 'الكهف').some(h => h.id === 'q:18')).toBe(true);
    expect(first('sv', 'bibliotek')).toBe('f:library');
  });

  it('asks for every word, and says nothing for nothing', () => {
    expect(findIn(index('en'), 'qibla zebra')).toEqual([]);
    expect(findIn(index('en'), '   ')).toEqual([]);
  });

  it('gives one thing once', () => {
    const hits = findIn(index('en'), 'downloads');
    expect(hits.filter(h => JSON.stringify(h.to) === '{"screen":"SettingsDownloads"}' && h.title === 'Downloads')).toHaveLength(1);
  });
});
