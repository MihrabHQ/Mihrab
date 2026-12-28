import { readFileSync } from 'fs';
import path from 'path';
import { buildDuaIndex, searchDuas } from '../src/duas/duaSearch';

const strings = (l: string) =>
  JSON.parse(readFileSync(path.join(__dirname, '..', 'src/i18n/locales', `${l}.json`), 'utf8')).duas;
const index = (l: string) => {
  const s = strings(l);
  return buildDuaIndex((key, fallback) => {
    const [, a, b] = key.split('.');
    return (a === 'cat' ? s.cat[b] : s[a]?.title) ?? fallback;
  });
};
const en = index('en');
const ids = (q: string, i = en) => searchDuas(q, i).map(d => d.id);

describe('finding a dua', () => {
  it.each([
    ['istikhara', 'guidance_istikharah'],
    ['debt', 'distress_debt'],
    ['wudu', 'prayer_after_wudu'],
    ['qunut', 'prayer_qunut'],
    ['talbiyah', 'hajj_talbiyah'],
  ])('%s, by its name, first', (q, id) => {
    expect(ids(q).slice(0, 3)).toContain(id);
  });

  it('by Arabic, vowelled or not, and in the muṣḥaf’s spelling', () => {
    expect(ids('سبحانك اللهم وبحمدك')).toContain('prayer_open_glory');
    expect(ids('أَنْتَ ٱلسَّمِيعُ ٱلْعَلِيمُ')).toContain('quran_2_127');
    expect(ids('انت السميع العليم')).toContain('quran_2_127');
    expect(ids('القوم الكافرين')).toContain('quran_2_250');
  });

  it('by how it sounds, however it is spaced', () => {
    expect(ids('labbayk')).toContain('hajj_talbiyah');
    expect(ids('allahummaghfir')).toContain('asking_five_words');
    expect(ids('rabbana atina')).toContain('guidance_rabbana_atina');
  });

  it('by its source and its meaning', () => {
    expect(ids('Muslim 2720')[0]).toBe('asking_set_right');
    expect(ids('snow and hail')).toContain('prayer_open_distance');
  });

  it('in the reader’s own language, and in English there too', () => {
    const sv = index('sv');
    expect(ids('skulder', sv)[0]).toBe('distress_debt');
    expect(ids('debt', sv)).toContain('distress_debt');
    expect(ids('الدين', index('ar'))).toContain('distress_debt');
    expect(ids('ইফতার', index('bn'))).toContain('fasting_host');
  });

  it('finds nothing for one letter, or for what is not there', () => {
    expect(ids('a')).toEqual([]);
    expect(ids('xylophone')).toEqual([]);
  });

  it('names nothing twice', () => {
    const all = ids('allah');
    expect(new Set(all).size).toBe(all.length);
  });
});
