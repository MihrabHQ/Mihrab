/**
 * Part of the app in Arabic while the rest is not.
 *
 * The Hadith tab did this first (`hadith/HadithUiScope.tsx`): someone who
 * reads hadith in Arabic and keeps the app in English had Arabic hadith
 * under English headings. The Qur'an and the adhkār are Arabic for
 * everyone, so the same reader had the same two languages on every page
 * of those tabs — and they are the two tabs that reader would most want
 * to be an Arabic book. Settings › Appearance › "Pages in Arabic" now has
 * a switch for each (`quranInArabic`, `dhikrInArabic`); the Hadith tab
 * keeps following its own language setting.
 *
 * With a switch on, every page of that tab is Arabic and laid out right
 * to left, exactly as it is when the whole app is in Arabic; the tab bar,
 * the other tabs and Settings stay in the app's language. What is READ
 * beside the Arabic — the translation, the tafsir, the transliteration —
 * is chosen by `settings.language` and the reader's own picks, not by the
 * words on the buttons, and does not change.
 *
 * HOW, AND WHY NOT A `t` PASSED DOWN. Everything under these pages asks
 * `useTranslation()` — for its words, and (`useLayoutRtl`, `foreignText`)
 * for which way the page runs. So the pages are given an i18n of their
 * own, a clone fixed to Arabic that shares the app's resources, through
 * react-i18next's provider, and a `direction: 'rtl'` on their root, which
 * is how the app mirrors itself anyway (`layoutDirection.ts`). Nothing
 * under them needs to know. A sheet opened from such a page is under it
 * in the tree, and follows.
 *
 * A title the NAVIGATOR draws (Tilāwah, Hifz, Khatmah, the colours'
 * guide) is outside the page: `RootNavigator` asks `arabicI18n()` for
 * those when the switch is on.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { I18nextProvider, useTranslation } from 'react-i18next';
import type { i18n as I18n } from 'i18next';
import baseI18n, { ensureLanguage } from './index';
import { isRtlLanguage } from './layoutDirection';
import { useArabicUiAsked, type ArabicUiArea } from './arabicPages';

export { useArabicUiAsked, type ArabicUiArea };

let arabic: I18n | null = null;
/** The app's i18n, fixed to Arabic. Made once, on first use. */
export function arabicI18n(): I18n {
  if (!arabic) {
    ensureLanguage('ar');
    arabic = baseI18n.cloneInstance({ lng: 'ar' });
    void arabic.changeLanguage('ar');
  }
  return arabic;
}

/** Whether pages asked to be Arabic are, over an app in `appLanguage`: not when it is Arabic already. */
export function arabicUiOver(asked: boolean, appLanguage: string | null | undefined): boolean {
  return asked && (appLanguage || 'en').split('-')[0] !== 'ar';
}

/** Its children in Arabic and right to left when `on`; as they are otherwise. */
export function ArabicUiScope({ on, children }: { on: boolean; children: React.ReactNode }) {
  const { i18n } = useTranslation();
  if (!arabicUiOver(on, i18n.language)) return <>{children}</>;
  // Urdu is mirrored already: only the words change.
  const mirrored = isRtlLanguage(i18n.language);
  return (
    <I18nextProvider i18n={arabicI18n()}>
      <View style={mirrored ? styles.fill : styles.rtl}>{children}</View>
    </I18nextProvider>
  );
}

/** A screen of `area`, inside the scope. */
export function withArabicUi<P extends object>(
  Screen: React.ComponentType<P>,
  name: string,
  area: ArabicUiArea,
): React.ComponentType<P> {
  const Scoped = (props: P) => {
    const on = useArabicUiAsked(area);
    return (
      <ArabicUiScope on={on}>
        <Screen {...props} />
      </ArabicUiScope>
    );
  };
  Scoped.displayName = name;
  return Scoped;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  rtl: { flex: 1, direction: 'rtl' },
});
