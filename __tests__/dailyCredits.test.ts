/**
 * §3 of docs/daily-cards-plan.md: every combination of what a card shows
 * produces exactly the credits for what is shown, and nothing for what is
 * hidden.
 */
import i18n from '../src/i18n';
import {
  cardCredits,
  HADEETHENC_SITE,
  QURAN_ALIGN_CREDIT,
  QURANENC_SITE,
  TANZIL_CREDIT,
  type AyahCredits,
} from '../src/daily/card/credits';
import { languageLabel } from '../src/i18n/languages';
import { QURANENC_VERSIONS } from '../src/quran/quranencVersions';
import { RIWAYAT } from '../src/quran/riwayat';
import { TAFSIR_EDITIONS } from '../src/quran/tafsir';
import { QURAN_TRANSLATIONS } from '../src/quran/translations';

const LOCALES = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];

afterAll(() => i18n.changeLanguage('en'));

describe('the registries carry what the credits need', () => {
  it('names a QuranEnc version for every QuranEnc translation', () => {
    const missing = QURAN_TRANSLATIONS.filter(e => e.source === 'quranenc' && !QURANENC_VERSIONS[e.sourceId ?? e.id]);
    expect(missing.map(e => e.id)).toEqual([]);
  });
});

describe('every combination', () => {
  const translations = [null, ...QURAN_TRANSLATIONS];
  const tafsirs = [null, ...TAFSIR_EDITIONS];

  it('credits exactly what is shown', () => {
    let n = 0;
    for (const r of RIWAYAT) {
      for (const tr of translations) {
        for (const tf of tafsirs) {
          for (const [reciter, wordTimings] of [[null, false], ['Abu Bakr al-Shatri', false], ['Abu Bakr al-Shatri', true]] as const) {
            const input: AyahCredits = { kind: 'ayah', surah: 103, from: 1, to: 3, riwayah: r.id, translation: tr, tafsir: tf, reciter, wordTimings };
            const lines = cardCredits(input, { language: 'en' });
            n++;
            const expected = 1 + (r.id !== 'hafs' ? 1 : 0) + (tr ? 1 : 0) + (tf ? 1 : 0) + (reciter ? 1 : 0) + (reciter && wordTimings ? 1 : 0);
            expect(lines).toHaveLength(expected);
            expect(lines[0]).toMatch(/· \u2066103:1–3\u2069$/);
            let i = 1;
            if (r.id !== 'hafs') expect(lines[i++]).toMatch(r.reading === 'hafs' ? /^Script: / : /^Reading tradition: /);
            if (tr) {
              const line = lines[i++];
              expect(line.startsWith(tr.label)).toBe(true);
              if (tr.source === 'quranenc') {
                expect(line).toContain(QURANENC_SITE);
                expect(line).toContain(`\u2066v${QURANENC_VERSIONS[tr.sourceId ?? tr.id]}\u2069`);
              } else {
                expect(line).toContain(TANZIL_CREDIT);
              }
            }
            if (tf) {
              const line = lines[i++];
              expect(line).toContain(tf.label);
              expect(line.startsWith('Tafsir: ')).toBe(true);
              expect(line.includes(`${tf.label} (${languageLabel(tf.locale)})`)).toBe(!tf.locale.startsWith('en'));
              expect(line.includes(TANZIL_CREDIT)).toBe(tf.source === 'tanzil');
            }
            if (reciter) expect(lines[i++]).toBe(`Recitation: ${reciter}`);
            if (reciter && wordTimings) expect(lines[i++]).toContain(QURAN_ALIGN_CREDIT);
            // Nothing hidden leaks in.
            if (!tr) expect(lines.some(l => l.includes(QURANENC_SITE))).toBe(false);
            if (!reciter) expect(lines.some(l => l.includes(QURAN_ALIGN_CREDIT))).toBe(false);
          }
        }
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it('credits a hadith card with its reference, grade and HadeethEnc', () => {
    expect(cardCredits({ kind: 'hadith', reference: 'Sahih al-Bukhari 1', grade: 'Sahih' }, { language: 'en' })).toEqual([
      'Sahih al-Bukhari 1 · Sahih',
      `Source: ${HADEETHENC_SITE}`,
    ]);
    expect(cardCredits({ kind: 'hadith', reference: 'Riyad as-Salihin 12', grade: null }, { language: 'en' })).toHaveLength(2);
    // HadeethEnc's terms: name the version republished.
    expect(cardCredits({ kind: 'hadith', reference: 'Sahih Muslim 2564', grade: null, version: '2026-11-25' }, { language: 'en' })[1]).toBe(
      `Source: ${HADEETHENC_SITE} · \u20662026-11-25\u2069`,
    );
  });

  it('writes a single ayah without a range', () => {
    const lines = cardCredits({ kind: 'ayah', surah: 39, from: 53, to: 53, riwayah: 'hafs', translation: null, tafsir: null }, { language: 'en' });
    expect(lines).toEqual([expect.stringMatching(/ · \u206639:53\u2069$/)]);
  });
});

describe('in every language', () => {
  it.each(LOCALES)('%s: every line is translated, and proper nouns are left alone', async lang => {
    await i18n.changeLanguage(lang);
    const warsh = cardCredits(
      {
        kind: 'ayah',
        surah: 103,
        from: 1,
        to: 3,
        riwayah: 'warsh',
        translation: QURAN_TRANSLATIONS.find(e => e.source === 'quranenc')!,
        tafsir: TAFSIR_EDITIONS[0],
        reciter: 'Abu Bakr al-Shatri',
        wordTimings: true,
      },
      { language: lang },
    );
    const indopak = cardCredits({ kind: 'ayah', surah: 1, from: 1, to: 1, riwayah: 'indopak', translation: null, tafsir: null }, { language: lang });
    for (const line of [...warsh, ...indopak]) {
      expect(line).not.toMatch(/dailyCard\.|quran\.riwayah|\{\{/);
    }
    expect(warsh.join('\n')).toContain(QURANENC_SITE);
    expect(warsh.join('\n')).toContain(QURAN_ALIGN_CREDIT);
  });
});

describe('Latin runs in a right-to-left credit line (§4.7)', () => {
  it('isolates the ayah reference left-to-right, in every language', () => {
    const { ayahReference } = require('../src/daily/card/credits');
    for (const lang of ['ar', 'ur', 'en']) {
      expect(ayahReference(103, 1, 3, lang)).toMatch(/ · ⁦103:1–3⁩$/);
      expect(ayahReference(2, 255, 255, lang)).toMatch(/ · ⁦2:255⁩$/);
    }
  });
});
