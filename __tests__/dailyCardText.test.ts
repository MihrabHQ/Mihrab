/**
 * What a card says (docs/daily-cards-plan.md §1.7, §3; D38).
 */
import fs from 'fs';
import path from 'path';

jest.mock('../src/quran/ayahPassages', () => ({
  hafsTranslation: jest.fn(async (ed: string, s: number, from: number, to: number) => `${ed} ${s}:${from}-${to}`),
  hafsTranslationParts: jest.fn(async (ed: string, s: number, from: number, to: number) => [`${ed} ${s}:${from}-${to}`]),
  hafsTafsir: jest.fn(async (ed: string, s: number, from: number, to: number) => `${ed} ${s}:${from}-${to}`),
}));
jest.mock('../src/quran/quran', () => {
  const actual = jest.requireActual('../src/quran/quran');
  return {
    ...actual,
    loadSurah: jest.fn(async (n: number) => ({ arabic: mockBundled(n) })),
  };
});
jest.mock('../src/quran/riwayahData', () => ({
  riwayahAyahText: jest.fn((id: string, s: number, a: number) => (id === 'hafs' ? null : `${id} text ${s}:${a}`)),
}));

function mockBundled(n: number): string[] {
  const file = path.join(__dirname, '..', 'assets', 'quran', 'surahs', `${String(n).padStart(3, '0')}.json`);
  return JSON.parse(fs.readFileSync(file, 'utf8')).arabic;
}
const bundled = mockBundled;

import {
  cardArabic,
  hafsSpanOf,
  loadAyahCardText,
  sharedText,
  withoutBasmalah,
  withoutHizbMark,
} from '../src/daily/card/cardText';

describe('the basmalah', () => {
  it('comes off every first āyah that carries it, by its letters, whatever the order of its marks', () => {
    const left: number[] = [];
    for (let s = 2; s <= 114; s++) {
      if (s === 9) continue;
      const first = cardArabic(s, 1, bundled(s)[0]);
      if (/^بِّ?سْمِ/.test(first) && /ٱلرَّحِيمِ/.test(first.split(/\s+/).slice(0, 4).join(' '))) left.push(s);
    }
    expect(left).toEqual([]);
    expect(cardArabic(103, 1, bundled(103)[0])).toBe('وَٱلْعَصْرِ');
  });

  it('stays where it is the āyah: al-Fātiḥah 1', () => {
    const f = bundled(1)[0];
    expect(cardArabic(1, 1, f)).toBe(f.trim());
  });

  it('stays out of al-Tawbah, which has none', () => {
    const t = bundled(9)[0];
    expect(cardArabic(9, 1, t)).toBe(withoutHizbMark(t));
  });

  it('is matched with hamzat al-waṣl written as a plain alef, as other prints spell it', () => {
    expect(withoutBasmalah('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ قُلْ هُوَ')).toBe('قُلْ هُوَ');
  });

  it('is never taken from a text that only starts like it', () => {
    expect(withoutBasmalah('بِسْمِ اللَّهِ مَجْرَاهَا وَمُرْسَاهَا')).toBe('بِسْمِ اللَّهِ مَجْرَاهَا وَمُرْسَاهَا');
  });
});

describe('the ḥizb mark (D38)', () => {
  it('is taken off; the sajdah mark stays', () => {
    const z = bundled(39)[52];
    expect(z).toContain('۞');
    expect(cardArabic(39, 53, z)).not.toContain('۞');
    expect(withoutHizbMark('… ۩')).toBe('… ۩');
  });
});

describe('the Ḥafṣ āyahs a unit means', () => {
  it('reads Warsh al-Baqarah 284–285 as Ḥafṣ 285–286', () => {
    expect(hafsSpanOf('warsh', 2, 284, 285)).toEqual([285, 286]);
  });
  it('reads Ḥafṣ as itself', () => {
    expect(hafsSpanOf('hafs', 103, 1, 3)).toEqual([1, 3]);
  });
});

describe('loading', () => {
  it('reads the riwāyah’s text in the reader’s numbering and the meaning over Ḥafṣ', async () => {
    const t = await loadAyahCardText({ surah: 2, from: 284, to: 285, riwayah: 'warsh', translation: 'en.sahih', tafsir: 'x' });
    expect(t.arabic.map(a => a.ayah)).toEqual([284, 285]);
    expect(t.arabic[0].text).toBe('warsh text 2:284');
    expect(t.translation).toBe('en.sahih 2:285-286');
    expect(t.tafsir).toBe('x 2:285-286');
  });

  it('reads the bundled Ḥafṣ text, and nothing it was not asked for', async () => {
    const t = await loadAyahCardText({ surah: 103, from: 1, to: 3, riwayah: 'hafs', translation: null, tafsir: null });
    expect(t.arabic[0].text).toBe('وَٱلْعَصْرِ');
    expect(t.translation).toBeNull();
    expect(t.tafsir).toBeNull();
    expect(t.missing).toBe(false);
  });

  it('prints no translation rather than part of one, and says which it is', async () => {
    const { hafsTranslationParts } = jest.requireMock('../src/quran/ayahPassages');
    hafsTranslationParts.mockImplementationOnce(async () => ['one', '', 'three']);
    const partial = await loadAyahCardText({ surah: 2, from: 284, to: 286, riwayah: 'hafs', translation: 'en.sahih', tafsir: null });
    expect(partial.translation).toBeNull();
    expect(partial.translationMissing).toBe('partial');
    hafsTranslationParts.mockImplementationOnce(async () => ['', '', '']);
    const none = await loadAyahCardText({ surah: 2, from: 284, to: 286, riwayah: 'hafs', translation: 'en.sahih', tafsir: null });
    expect(none.translation).toBeNull();
    expect(none.translationMissing).toBe('none');
    hafsTranslationParts.mockImplementationOnce(async () => ['one', 'two', 'three']);
    const whole = await loadAyahCardText({ surah: 2, from: 284, to: 286, riwayah: 'hafs', translation: 'en.sahih', tafsir: null });
    expect(whole.translation).toBe('one two three');
    expect(whole.translationMissing).toBeNull();
    const notAsked = await loadAyahCardText({ surah: 103, from: 1, to: 3, riwayah: 'hafs', translation: null, tafsir: null });
    expect(notAsked.translationMissing).toBeNull();
  });

  it('says so when the riwāyah\u2019s text is not on the device, rather than drawing nothing', async () => {
    const { riwayahAyahText } = jest.requireMock('../src/quran/riwayahData');
    riwayahAyahText.mockImplementationOnce(() => null);
    const t = await loadAyahCardText({ surah: 103, from: 1, to: 1, riwayah: 'warsh', translation: null, tafsir: null });
    expect(t.missing).toBe(true);
  });
});

describe('the shared text', () => {
  it('carries the words and the credits, and no link', () => {
    const s = sharedText({ arabic: 'A', translation: 'T', tafsir: null, credits: ['Al-ʿAṣr · 103:1–3', 'Sahih International · Tanzil Project'] });
    expect(s).toBe('A\n\nT\n\nAl-ʿAṣr · 103:1–3\nSahih International · Tanzil Project');
    expect(s).not.toMatch(/https?:/);
  });
});
