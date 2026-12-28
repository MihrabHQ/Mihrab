/** The long groups in their parts, a source in its three, and the adhkār of the hour. */
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { DUA_CATEGORIES, DUAS, duasByCategory } from '../src/duas/duas';
import { DIVIDED, partsOf, titleUnder } from '../src/duas/duaParts';
import { sourceParts } from '../src/duas/duaSourceParts';
import { adhkarFor } from '../src/duas/adhkarNow';

const LOCALES = path.join(__dirname, '../src/i18n/locales');
const locales = readdirSync(LOCALES).map(f => [f.replace('.json', ''), JSON.parse(readFileSync(path.join(LOCALES, f), 'utf8')).duas] as const);

describe('a divided group', () => {
  it.each(DIVIDED)('%s has each of its duas once, and no other', category => {
    const parts = partsOf(category)!;
    const ids = parts.flatMap(p => p.duas.map(d => d.id));
    expect([...ids].sort()).toEqual(duasByCategory(category).map(d => d.id).sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('is every group too long to look through, but for the two recited through', () => {
    const long = DUA_CATEGORIES.filter(c => duasByCategory(c).length >= 20 && c !== 'morning' && c !== 'evening');
    expect(long.filter(c => !DIVIDED.includes(c))).toEqual([]);
  });

  it.each(locales)('has its headings in %s', (_lang, duas) => {
    for (const c of DIVIDED) for (const p of partsOf(c)!) expect(duas.part[p.id]).toBeTruthy();
  });
});

describe('a title under its heading', () => {
  it('leaves out the words the heading says', () => {
    expect(titleUnder('Before the salam', 'Before the salam — refuge from four things', 'en')).toBe('Refuge from four things');
    expect(titleUnder('Antes del salam', 'Antes del salam: el Uno, el Eterno', 'es')).toBe('El Uno, el Eterno');
    expect(titleUnder('出拜前', '出拜前——独一的、万物所依的主', 'zh')).toBe('独一的、万物所依的主');
  });

  it('is whole where it says something else', () => {
    expect(titleUnder('Before the salam', 'In the prayer — by Your knowledge of the unseen', 'en')).toBe('In the prayer — by Your knowledge of the unseen');
    expect(titleUnder('The tashahhud', 'The tashahhud', 'en')).toBe('The tashahhud');
  });

  it.each(locales)('is shorter before the salam in %s', (lang, duas) => {
    const heading = duas.part.salam;
    expect(titleUnder(heading, duas.prayer_end_four.title, lang).length).toBeLessThan(duas.prayer_end_four.title.length);
  });
});

describe('a source in its parts', () => {
  const words = (s: string) => s.match(/[\p{L}\p{M}\d]+/gu)!.sort();

  it('loses no word of any source', () => {
    for (const d of DUAS) {
      const { from, note, grades } = sourceParts(d.source);
      expect([d.id, words([from, note, grades].join(' '))]).toEqual([d.id, words(d.source)]);
    }
  });

  it('keeps where it is from short', () => {
    expect(DUAS.map(d => sourceParts(d.source).from).filter(s => s.length > 75 && !s.startsWith('Sahih al-Bukhari 142'))).toEqual([]);
  });

  it('puts each in its place', () => {
    const of = (id: string) => sourceParts(DUAS.find(d => d.id === id)!.source);
    expect(of('prayer_end_garden')).toEqual({
      from: 'Sunan Abi Dawud 792',
      note: null,
      grades: 'Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
    });
    expect(of('fasting_insulted')).toEqual({ from: 'Sahih al-Bukhari 1894', note: 'Said twice', grades: null });
    expect(of('morning_05_ilm_nafi').note).toBe('Said after the Fajr prayer');
    expect(of('guidance_istikharah').from).toBe('Sahih al-Bukhari 1162');
    expect(of('food_after_min_ghayri_hawlin').from).toBe('Sunan Abi Dawud 4023, Jami at-Tirmidhi 3458');
    expect(of('morning_01_ayat_kursi')).toEqual({ from: 'Quran 2:255 — narrated by al-Hakim and Ibn Hibban', note: null, grades: null });
  });
});

describe('the adhkār of the hour', () => {
  const day = { Fajr: '05:30', Dhuhr: '12:10', Asr: '14:40', Maghrib: '17:00', Isha: '18:45' };
  const at = (h: number, m = 0, times: Record<string, string> = day) => adhkarFor(times as never, h * 60 + m);

  it('follows the prayers', () => {
    expect([at(5, 29), at(5, 30), at(12, 9), at(12, 10), at(14, 40), at(18, 44), at(18, 45), at(0)]).toEqual([
      'sleep', 'morning', 'morning', null, 'evening', 'evening', 'sleep', 'sleep',
    ]);
  });

  it('knows an Isha after midnight', () => {
    const june = { ...day, Fajr: '02:10', Asr: '17:30', Maghrib: '22:08', Isha: '00:40' };
    expect([at(23, 30, june), at(0, 20, june), at(0, 45, june), at(2, 10, june)]).toEqual(['evening', 'evening', 'sleep', 'morning']);
  });

  it('says nothing without times it can read', () => {
    expect(at(6, 0, { ...day, Fajr: '--' })).toBeNull();
  });
});
