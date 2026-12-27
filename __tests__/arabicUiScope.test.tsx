/**
 * The Qur'an and Dhikr tabs in Arabic over an app in another language
 * (i18n/ArabicUiScope.tsx): a switch each in Settings › Appearance, the
 * mechanism the Hadith tab already used.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from '../jest/tree';
import { readFileSync } from 'fs';
import path from 'path';
import { useTranslation } from 'react-i18next';
import i18n from '../src/i18n';
import { ArabicUiScope, arabicI18n, arabicUiOver, withArabicUi } from '../src/i18n/ArabicUiScope';
import { arabicPagesAsked, setArabicPages } from '../src/i18n/arabicPages';
import { hifzPortionName, hifzSurahName } from '../src/quran/hifzLabels';
import { surahName } from '../src/quran/surahName';
import { useLayoutRtl } from '../src/i18n/useLayoutRtl';
import { hadithUiIsArabic } from '../src/hadith/HadithUiScope';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { sourceOf } from '../jest/sourceOf';

const read = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf-8');
const ar = require('../src/i18n/locales/ar.json');
const en = require('../src/i18n/locales/en.json');

function Probe() {
  const { t } = useTranslation();
  const rtl = useLayoutRtl();
  return <Text>{`${t('nav.quran')}|${rtl ? 'rtl' : 'ltr'}`}</Text>;
}
const probeText = (r: ReactTestRenderer) => [r.root.findByType(Text).props.children].flat().join('');
const directionOf = (r: ReactTestRenderer) =>
  r.root.findAllByType(View).map(v => [v.props.style].flat(3).find(s => s?.direction)?.direction).find(Boolean);

async function render(on: boolean) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(
      <ArabicUiScope on={on}>
        <Probe />
      </ArabicUiScope>,
    );
  });
  mounted.push(r);
  return r;
}

const mounted: ReactTestRenderer[] = [];

describe('a tab in Arabic over an app in another language', () => {
  afterEach(async () => {
    await act(async () => {
      for (const r of mounted.splice(0)) r.unmount();
    });
    await i18n.changeLanguage('en');
  });

  it('off by default, for both', () => {
    expect(DEFAULT_SETTINGS.quranInArabic).toBe(false);
    expect(DEFAULT_SETTINGS.dhikrInArabic).toBe(false);
  });

  it('only when asked, and never over an app that is Arabic already', () => {
    expect(arabicUiOver(true, 'en')).toBe(true);
    expect(arabicUiOver(true, 'sv')).toBe(true);
    expect(arabicUiOver(true, 'ur')).toBe(true);
    expect(arabicUiOver(true, 'ar')).toBe(false);
    expect(arabicUiOver(false, 'en')).toBe(false);
    expect(arabicUiOver(true, undefined)).toBe(true);
  });

  it('on: the words are Arabic and the page runs right to left, the app untouched', async () => {
    await i18n.changeLanguage('en');
    const r = await render(true);
    expect(probeText(r)).toBe(`${ar.nav.quran}|rtl`);
    expect(directionOf(r)).toBe('rtl');
    expect(i18n.language).toBe('en');
    expect(i18n.t('nav.quran')).toBe(en.nav.quran);
  });

  it('off: nothing is wrapped and nothing changes', async () => {
    await i18n.changeLanguage('en');
    const r = await render(false);
    expect(probeText(r)).toBe(`${en.nav.quran}|ltr`);
    expect(directionOf(r)).toBeUndefined();
  });

  it('over Urdu only the words change: the tree is mirrored already', async () => {
    await i18n.changeLanguage('ur');
    const r = await render(true);
    expect(probeText(r)).toBe(`${ar.nav.quran}|rtl`);
    expect(directionOf(r)).toBeUndefined();
  });

  it('over Arabic it does nothing', async () => {
    await i18n.changeLanguage('ar');
    const r = await render(true);
    expect(directionOf(r)).toBeUndefined();
  });

  it('a screen follows its own switch, and the other tab does not', async () => {
    const QuranProbe = withArabicUi(Probe, 'QuranProbe', 'quran');
    const DhikrProbe = withArabicUi(Probe, 'DhikrProbe', 'dhikr');
    await i18n.changeLanguage('en');
    let q!: ReactTestRenderer;
    let d!: ReactTestRenderer;
    await act(async () => {
      q = create(<QuranProbe />);
      d = create(<DhikrProbe />);
    });
    mounted.push(q, d);
    expect(probeText(q)).toBe(`${en.nav.quran}|ltr`);
    await act(async () => {
      setArabicPages({ quran: true, dhikr: false });
    });
    expect(arabicPagesAsked('quran')).toBe(true);
    expect(probeText(q)).toBe(`${ar.nav.quran}|rtl`);
    expect(probeText(d)).toBe(`${en.nav.quran}|ltr`);
    await act(async () => {
      setArabicPages({ quran: false, dhikr: true });
    });
    expect(probeText(q)).toBe(`${en.nav.quran}|ltr`);
    expect(probeText(d)).toBe(`${ar.nav.quran}|rtl`);
    await act(async () => {
      setArabicPages({});
    });
  });

  it('the settings provider tells the pages', () => {
    const provider = read('src/context/PrayerSettingsContext.tsx');
    expect(provider).toContain('setArabicPages({ quran: settings.quranInArabic, dhikr: settings.dhikrInArabic });');
  });

  it('a surah is named in the page’s language, not the app’s', async () => {
    // Found on the emulator: "يُستحب الآن — Al-Kahf, Al-Mulk" on an Arabic
    // Qur'an tab over an English app. The names asked the app's language.
    await i18n.changeLanguage('en');
    expect(hifzSurahName(18, 'ar')).toBe('الكهف');
    expect(hifzSurahName(18, 'en')).toBe('Al-Kahf');
    expect(surahName({ arabic: 'الكهف', romanized: 'Al-Kahf' }, 'ar')).toBe('الكهف');
    // Left out, it is still the app's.
    expect(surahName({ arabic: 'الكهف', romanized: 'Al-Kahf' })).toBe('Al-Kahf');
    const t = arabicI18n().t;
    const whole = { id: 'x', from: { surah: 67, ayah: 1 }, to: { surah: 67, ayah: 30 } } as never;
    expect(typeof hifzPortionName(whole, t, 'ar')).toBe('string');
    for (const file of [
      'src/screens/quran/HifzScreen.tsx',
      'src/screens/quran/HifzEntry.tsx',
      'src/screens/quran/ReadRecommendations.tsx',
      'src/screens/quran/TranslationSurahScreen.tsx',
      'src/screens/quran/MushafSurahScreen.tsx',
      'src/quran/mushaf/AyahActionSheet.tsx',
      'src/quran/mushafReaderCore.tsx',
    ]) {
      const src = read(file);
      expect(src).not.toMatch(/hifzSurahName\([\w.]+\)/);
      expect(src).not.toMatch(/hifzPortionName\(\w+, t\)/);
      expect(src).not.toMatch(/[^a-zA-Z]surahName\(surah\)/);
      expect(src).not.toMatch(/mushafSurahName\(surah\)/);
    }
  });

  it('the Hadith tab stands on the same scope and keeps its own condition', () => {
    expect(hadithUiIsArabic('ar', 'en')).toBe(true);
    expect(hadithUiIsArabic('auto', 'en')).toBe(false);
    expect(read('src/hadith/HadithUiScope.tsx')).toContain("from '../i18n/ArabicUiScope'");
    expect(arabicI18n().language).toBe('ar');
  });

  it('every Quran screen and the Dhikr tab are inside the scope', () => {
    for (const [file, name, area] of [
      ['src/screens/QuranScreen.tsx', 'QuranScreen', 'quran'],
      ['src/screens/QuranSurahScreen.tsx', 'QuranSurahScreen', 'quran'],
      ['src/screens/quran/TilawahScreen.tsx', 'TilawahScreen', 'quran'],
      ['src/screens/quran/HifzScreen.tsx', 'HifzScreen', 'quran'],
      ['src/screens/quran/KhatmahScreen.tsx', 'KhatmahScreen', 'quran'],
      ['src/screens/quran/QuranRootScreen.tsx', 'QuranRootScreen', 'quran'],
      ['src/quran/tajweed/TajweedGuideScreen.tsx', 'TajweedGuideScreen', 'quran'],
      ['src/screens/DhikrScreen.tsx', 'DhikrScreen', 'dhikr'],
    ]) {
      expect(read(file)).toContain(`export const ${name} = withArabicUi(${name}Page, '${name}', '${area}');`);
    }
  });

  it('the titles the navigator draws for Quran pages follow the switch', () => {
    const nav = read('src/navigation/RootNavigator.tsx');
    expect(nav).toContain("arabicUiOver(useArabicUiAsked('quran'), i18n.language)");
    for (const key of ['quran.listenTitle', 'hifz.title', 'quran.khatmah', 'tajweed.guideTitle']) {
      expect(nav).toContain(`title: quranT('${key}'`);
    }
  });

  it('Settings › Appearance has a switch for each, and none in an Arabic app', () => {
    const card = read('src/screens/settings/LanguageCard.tsx');
    expect(card).toContain("settings.language !== 'ar' ? (");
    expect(card).toContain('onValueChange={quranInArabic => update({ quranInArabic })}');
    expect(card).toContain('onValueChange={dhikrInArabic => update({ dhikrInArabic })}');
    expect(card.indexOf('settings-quran-in-arabic')).toBeGreaterThan(card.indexOf("settings.language !== 'ar'"));
  });

  it('what is read beside the Arabic still follows the app language, not the scope', () => {
    // The translation, tafsir and transliteration are picked from
    // `settings.language`; a hook's `i18n.language` there would turn a
    // Swedish reader's translation off with the switch.
    expect(read('src/quran/useActiveEdition.ts')).toContain('defaultEditionForLocale(settings.language)');
    expect(sourceOf('src/screens/quran/TranslationSurahScreen.tsx')).toContain(
      'resolveTransliteration(quran.prefs.transliterationStyle, settings.language)',
    );
  });
});
