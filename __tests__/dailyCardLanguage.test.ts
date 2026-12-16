import { WHOLE_PACK, hencPackKey } from '../src/hadith/catalog';
/**
 * The language of a card's translation, tafsir or explanation: what is
 * offered, what a choice falls back to, and that it is remembered.
 */
import fs from 'fs';
import path from 'path';
import {
  LAST_RESORT_EDITION,
  ayahCardLanguages,
  cardLanguage,
  cardLanguageName,
  cardTranslationEdition,
  hadithCardLanguages,
  hadithCardLanguage,
  hadithCardLanguagesOffered,
} from '../src/daily/card/cardLanguage';
import { QURAN_TRANSLATIONS } from '../src/quran/translations';
import { TAFSIR_EDITIONS } from '../src/quran/tafsir';
import { coerceCardChoices } from '../src/daily/types';

describe('what is offered', () => {
  it('an ayah card: every language with a translation or a tafsir, the app\'s own order first', () => {
    const langs = ayahCardLanguages();
    for (const e of QURAN_TRANSLATIONS) expect(langs).toContain(e.locale);
    for (const e of TAFSIR_EDITIONS) expect(langs).toContain(e.locale);
    expect(new Set(langs).size).toBe(langs.length);
    expect(langs.slice(0, 3)).toEqual(['en', 'sv', 'ar']);
    // Arabic has tafsir and no translation, and is offered for it.
    expect(langs).toContain('ar');
  });

  it('a hadith card: the languages whose packs are on the phone, and nothing else', () => {
    // A pack's key is `henc/<pack>/<lang>`: the language is the LAST part.
    // Read from the middle, the one language every phone had was "all".
    expect(hadithCardLanguages(['henc/all/sv', 'henc/all/en', 'henc/set-1/en', 'nawawi/ar', 'books/bukhari', 'categories/en'])).toEqual(['en', 'sv']);
    expect(hadithCardLanguages(['henc/all/kmr', 'henc/all/tr'])).toEqual(['tr', 'kmr']);
    expect(hadithCardLanguages([hencPackKey(WHOLE_PACK, 'ar')])).toEqual(['ar']);
    expect(hadithCardLanguages([])).toEqual([]);
  });

  it('names a language in itself', () => {
    expect(cardLanguageName('sv')).toBe('Svenska');
    expect(cardLanguageName('ar')).toBe('العربية');
    expect(cardLanguageName('ms')).toBe('Bahasa Melayu');
    expect(cardLanguageName('zz')).toBe('zz');
  });
});

describe('the language the card is in', () => {
  const offered = ['en', 'sv', 'tr'];
  it('is the one chosen, while it is still offered', () => {
    expect(cardLanguage('tr', 'sv', offered)).toBe('tr');
  });
  it('else the reader\'s own, by its base', () => {
    expect(cardLanguage(undefined, 'sv-SE', offered)).toBe('sv');
    expect(cardLanguage('de', 'sv', offered)).toBe('sv');
  });
  it('else English, else the first there is: never a language with nothing in it', () => {
    expect(cardLanguage(undefined, 'ar', offered)).toBe('en');
    expect(cardLanguage('de', 'ar', ['sv', 'tr'])).toBe('sv');
  });
  it('with nothing offered, the reader\'s own', () => {
    expect(cardLanguage('de', 'ar', [])).toBe('ar');
  });
});

describe('the translation an ayah card uses', () => {
  const bundled = QURAN_TRANSLATIONS.filter(e => !e.source);
  const downloaded = QURAN_TRANSLATIONS.filter(e => e.source);

  it('is the reader\'s own edition when it is in the card\'s language', () => {
    const e = downloaded.find(d => bundled.some(b => b.locale === d.locale))!;
    expect(cardTranslationEdition(e.locale, e.id)).toBe(e.id);
  });
  it('else that language\'s edition that ships in the app, before one that needs a download', () => {
    for (const b of bundled) {
      const got = QURAN_TRANSLATIONS.find(e => e.id === cardTranslationEdition(b.locale, 'nothing'))!;
      expect(got.locale).toBe(b.locale);
      expect(got.source).toBeUndefined();
    }
  });
  it('steps past an edition with no text on this phone, and ends at English', () => {
    const lang = 'tr';
    const all = QURAN_TRANSLATIONS.filter(e => e.locale === lang).map(e => e.id);
    const seen = new Set<string>();
    for (let i = 0; i < all.length; i++) {
      const next = cardTranslationEdition(lang, all[0], seen);
      expect(all).toContain(next);
      expect(seen.has(next)).toBe(false);
      seen.add(next);
    }
    expect(cardTranslationEdition(lang, all[0], seen)).toBe(LAST_RESORT_EDITION);
  });
  it('a language with tafsir only (Arabic) gets English under it', () => {
    expect(cardTranslationEdition('ar', 'en.pickthall')).toBe(LAST_RESORT_EDITION);
  });
  it('the last resort ships in the app', () => {
    expect(QURAN_TRANSLATIONS.find(e => e.id === LAST_RESORT_EDITION)?.source).toBeUndefined();
  });
});

describe('remembered', () => {
  it('keeps a language for ayat and another for hadith', () => {
    const c = coerceCardChoices({ language: 'tr', hadithLanguage: 'sv' });
    expect(c.language).toBe('tr');
    expect(c.hadithLanguage).toBe('sv');
  });
  it('drops what no build wrote', () => {
    const c = coerceCardChoices({ language: 'Turkish!', hadithLanguage: 7 });
    expect(c.language).toBeUndefined();
    expect(c.hadithLanguage).toBeUndefined();
  });
});

describe('the editor', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
  it('reads every text in the card\'s language and edition, not the reader\'s', () => {
    expect(src).not.toContain('translationId: editionId');
    expect(src.match(/translationId: cardEdition/g)?.length).toBeGreaterThanOrEqual(5);
  });
  it('unchosen, an ayah card is in the language of the reader\'s own translation', () => {
    expect(src).toContain('QURAN_TRANSLATIONS.find(e => e.id === editionId)?.locale ?? appLang,');
  });
  it('moves on from an edition with no text instead of drawing a blank card', () => {
    expect(src).toContain("b.translationMissing === 'none' && cardEdition !== LAST_RESORT_EDITION");
    expect(src).toContain('setNoTextIn(prev => new Set(prev).add(cardEdition));');
  });
  it('offers the languages only when there is a choice, the chosen one first, and saves it', () => {
    expect(src).toContain('{offeredLangs.length > 1 ? (');
    expect(src).toContain('chosenFirst(offeredLangs, l => l === lang)');
    expect(src).toContain("asked.kind === 'hadith' ? { hadithLanguage: l } : { language: l, tafsirEdition: undefined }");
  });
});

describe('a hadith card\'s language is chosen as an ayah card\'s is', () => {
  const ALL = ['en', 'sv', 'ar', 'bn', 'tr'];
  it('offers the languages on the phone first, then the rest of the shelf', () => {
    expect(hadithCardLanguagesOffered(['ar', 'en'], ALL)).toEqual(['ar', 'en', 'sv', 'bn', 'tr']);
    expect(hadithCardLanguagesOffered([], ALL)).toEqual(['en', 'sv', 'ar', 'bn', 'tr']);
  });
  it('unchosen, it is the reader\'s own among those on the phone, never one with nothing behind it', () => {
    expect(hadithCardLanguage(undefined, 'sv', ['en', 'ar'], ALL)).toBe('en');
    expect(hadithCardLanguage(undefined, 'ar', ['en', 'ar'], ALL)).toBe('ar');
  });
  it('chosen and on the phone, it is that one', () => {
    expect(hadithCardLanguage('ar', 'en', ['en', 'ar'], ALL)).toBe('ar');
  });
  it('chosen and not on the phone, it is still that one: the editor offers the download', () => {
    expect(hadithCardLanguage('bn', 'en', ['en', 'ar'], ALL)).toBe('bn');
    // …but not a language the shelf does not have.
    expect(hadithCardLanguage('xx', 'en', ['en', 'ar'], ALL)).toBe('en');
  });
  it('the editor fetches only when asked, the whole pack of the chosen language', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const ed = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
    expect(ed).toContain('void ensurePacks([hencPackKey(WHOLE_PACK, wanted)])');
    expect(ed).toContain("chip(false, t('hadith.download'), fetchHadithLang, 'lang-fetch')");
    expect(ed).toContain("t('dailyCard.hadithLangNotHere', { language: cardLanguageName(lang) })");
  });
});
