/**
 * Find in Mihrab (src/screens/find): that what it lists is there, says something in
 * every language, and that people's own words for a thing lead to it.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { execFileSync } from 'child_process';

import { searchSurahs } from '../src/quran/surahSearch';
import { buildFindIndex, FIND_FEATURES, FIND_PAGES, FIND_SECTIONS, FIND_SETTINGS, findIn, loadFindWords } from '../src/screens/find/findIndex';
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
const made = new Map<string, ReturnType<typeof buildFindIndex>>();
const index = (lang: string) => {
  let i = made.get(lang);
  if (!i) made.set(lang, (i = buildFindIndex(key => said(lang, key) ?? key, lang, loadFindWords())));
  return i;
};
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
    for (const s of FIND_SETTINGS) {
      expect([s.title, typeof said('en', s.title), typeof said('en', s.help ?? s.title)]).toEqual([s.title, 'string', 'string']);
    }
    for (const p of FIND_PAGES) expect(typeof said('en', p.title)).toBe('string');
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

  it('says nothing for nothing, and does not take a word for any other', () => {
    for (const q of ['   ', 'zebra', 'xyzzy', '…']) expect([q, findIn(index('en'), q)]).toEqual([q, []]);
    // One odd word does not empty the page.
    expect(first('en', 'qibla zebra')).toBe('f:qibla');
  });

  it('gives one thing once', () => {
    const hits = findIn(index('en'), 'downloads');
    expect(hits.filter(h => JSON.stringify(h.to) === '{"screen":"SettingsDownloads"}' && h.title === 'Downloads')).toHaveLength(1);
  });
});

describe('said another way', () => {
  it.each([
    // what it does
    ['how do I learn the quran by heart', 'f:hifz'],
    ['count beads after prayer', 'f:tasbih'],
    ['which way is mecca', 'f:qibla'],
    ['make the app dark', 'f:look'],
    ['change text size', 'f:look'],
    ['share prayer times as pdf', 'f:share'],
    ['listen to quran while sleeping', 'f:tilawah'],
    ['prayer time is wrong', 's:SettingsPrayerTimes:settings.prayerOffsets'],
    ['screen turns off', 's:SettingsQuranReading:quran.keepAwake'],
    ['suhoor alarm', 's:SettingsNotifications:settings.ramadanSuhoorAlert'],
    ['adhan does not play', 'f:sounds'],
    ['delete everything', 's:SettingsAbout:settings.resetApp'],
    // words of the same meaning
    ['new muslim', 'f:learnHadith'],
    ['women period', 'f:excused'],
    ['sudais', 'f:tilawah'],
    ['evil eye', 'd:protection_evil_eye'],
    ['dua for parents', 'd:family_for_parents'],
    ['bathroom', 'd:lavatory'],
    ['throne verse', 'd:morning_01_ayat_kursi'],
    // misspelt
    ['quibla', 'f:qibla'],
    ['tilwah', 'f:tilawah'],
    ['notificatons', 's:SettingsNotifications'],
    ['remindr', 'f:dhikrReminders'],
    // a surah, as anybody spells it
    ['yaseen', 'q:36'],
    ['ya seen', 'q:36'],
    ['surah rehman', 'q:55'],
    ['baqara', 'q:2'],
    ['al fatiha', 'q:1'],
    ['kahaf', 'q:18'],
    ['surah 36', 'q:36'],
  ])('"%s" finds %s first', (q, id) => expect(first('en', q)).toBe(id));
});

describe('in another language than the app is in', () => {
  it.each([
    ['bönetider', 't:today'],
    ['böneutrop', 'f:sounds'],
    ['mörkt läge', 'f:look'],
    ['lyssna på koranen', 'f:tilawah'],
    ['utantill', 'f:hifz'],
    ['missade böner', 'f:log'],
    ['inställningar', 't:settings'],
    ['القبلة', 'f:qibla'],
    ['الأذان', 'f:sounds'],
    ['سورة الكهف', 'q:18'],
    ['البقره', 'q:2'],
    ['دعاء النوم', 'd:sleep'],
    ['حفظ القرآن', 'f:hifz'],
    ['المسبحة', 'f:tasbih'],
    ['kıble', 'f:qibla'],
    ['namaz vakitleri', 't:today'],
    ['Gebetszeiten', 't:today'],
    ['Dunkelmodus', 'f:look'],
    ['ayuno', 'f:fasting'],
    ['hafalan', 'f:hifz'],
    ['кибла', 'f:qibla'],
    ['аль-Бакара', 'q:2'],
    ['क़िबला', 'f:qibla'],
    ['কিবলা', 'f:qibla'],
    ['礼拜时间', 't:today'],
    ['قبلہ', 'f:qibla'],
  ])('"%s" finds %s first, in English', (q, id) => expect(first('en', q)).toBe(id));

  it('and the other way round', () => {
    expect(first('sv', 'dark mode')).toBe('f:look');
    expect(first('ar', 'qibla')).toBe('f:qibla');
    expect(first('zh', 'memorize')).toBe('f:hifz');
    // What is found is still named in the app's own language.
    expect(findIn(index('sv'), 'القبلة')[0]?.title).toBe(said('sv', 'nav.compass'));
  });

  it('from a file that says what the locales say', () => {
    expect(() => execFileSync('node', ['--no-warnings', 'scripts/build-find-words.ts', '--check'], { cwd: join(__dirname, '..'), stdio: 'pipe' })).not.toThrow();
  });
});

describe('the surahs on the Quran page', () => {
  const numbers = (q: string) => searchSurahs(q).map(s => s.number);
  it('are found as they were: by letters, meaning and number, in order', () => {
    expect(numbers('')).toHaveLength(114);
    expect(numbers('Kahf')).toEqual([18]);
    expect(numbers('36')).toEqual([36]);
    expect(numbers('an-na').slice(0, 2)).toEqual([16, 27]);
  });
  it('and where that finds none, by sound, a slip, or another language', () => {
    for (const [q, n] of [['yaseen', 36], ['bakara', 2], ['kahaf', 18], ['rehman', 55], ['البقره', 2], ['аль-Бакара', 2], ['grottan', 18]] as const) expect([q, numbers(q)[0]]).toEqual([q, n]);
    expect(numbers('zebra')).toEqual([]);
  });
});
