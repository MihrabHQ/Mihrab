/**
 * Which tabs are asked to be in Arabic over an app in another language
 * (`ArabicUiScope.tsx`): the two switches of Settings › Appearance ›
 * "Pages in Arabic".
 *
 * They are settings (`quranInArabic`, `dhikrInArabic`), mirrored here
 * beside `i18n` the way the hadith language is (`hadith/hadithLang.ts`):
 * a page reads its switch through a subscription, with no settings
 * provider above it to depend on. `PrayerSettingsProvider` sets them.
 */
import { useSyncExternalStore } from 'react';

/** Which part of the app a switch covers. */
export type ArabicUiArea = 'quran' | 'dhikr';

const asked: Record<ArabicUiArea, boolean> = { quran: false, dhikr: false };
const listeners = new Set<() => void>();

export function setArabicPages(next: { quran?: unknown; dhikr?: unknown }): void {
  const quran = next.quran === true;
  const dhikr = next.dhikr === true;
  if (quran === asked.quran && dhikr === asked.dhikr) return;
  asked.quran = quran;
  asked.dhikr = dhikr;
  for (const l of listeners) l();
}

export function arabicPagesAsked(area: ArabicUiArea): boolean {
  return asked[area];
}

export const subscribeArabicPages = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const quranAsked = () => asked.quran;
const dhikrAsked = () => asked.dhikr;

/** Whether an area's switch is on, in React: follows the setting. */
export function useArabicUiAsked(area: ArabicUiArea): boolean {
  const read = area === 'quran' ? quranAsked : dhikrAsked;
  return useSyncExternalStore(subscribeArabicPages, read, read);
}
