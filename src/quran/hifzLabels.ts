/**
 * The words for a hifz portion — shared by the Qur'an tab's row, the Hifz
 * page and the ayah sheet, so a portion is called the same thing wherever
 * it is met.
 */
import type { TFunction } from 'i18next';
import { findSurah } from './quran';
import { surahName as localName } from './surahName';
import { daysBetween, portionSpan, type HifzPortion, type HifzRun } from './hifz';
import { juzExactly } from './hifzProgress';
import { ayahAtIndex, ayahCount, ayahIndexOf } from './ayahIndex';

/**
 * The surah's name as the app writes it in the reader's language: Arabic
 * script for Arabic, Urdu…, else transliterated.
 *
 * `language` is the PAGE's — `useTranslation().i18n.language` — which is
 * Arabic on a Qur'an page shown in Arabic over an app in another language
 * (`i18n/ArabicUiScope.tsx`). Asked of every caller, so none of them
 * reads the app's language behind React's back.
 */
export function hifzSurahName(n: number, language: string): string {
  const meta = findSurah(n);
  return meta ? localName(meta, language) : String(n);
}

/**
 * Ayahs of one surah, named: "An-Naba" when they are all of it, "Al-Baqarah
 * 255" for one ayah (#157: a single ayah held alone read "255–255"), else
 * "An-Naba 1–20". The one place a stretch of a surah gets its name.
 */
export function hifzAyahsName(surah: number, from: number, to: number, t: TFunction, language: string): string {
  const name = hifzSurahName(surah, language);
  if (from === 1 && to === ayahCount(surah)) return name;
  if (from === to) return `${name} ${from}`;
  return t('hifz.range', { defaultValue: '{{surah}} {{from}}–{{to}}', surah: name, from, to });
}

/** "An-Naba", "An-Naba 1–20", or "Al-Mulk 1 – Al-Qalam 10". */
export function hifzPortionName(p: HifzPortion, t: TFunction, language: string): string {
  const surahName = (n: number) => hifzSurahName(n, language);
  const span = portionSpan(p);
  if (span.surah === span.endSurah) return hifzAyahsName(span.surah, span.from, span.to, t, language);
  return t('hifz.rangeAcross', {
    defaultValue: '{{from}} – {{to}}',
    from: `${surahName(span.surah)} ${span.from}`,
    to: `${surahName(span.endSurah)} ${span.to}`,
  });
}

/**
 * A run's name, by what it covers: "Al-Mulk", "Al-Baqarah 142–176",
 * "Al-Ikhlas – An-Nas" (whole surahs), "Juz' 30" when it is exactly one.
 */
export function hifzRunName(run: HifzRun, t: TFunction, language: string): string {
  const [only] = run.portions;
  if (only && run.portions.length === 1) return hifzPortionName(only, t, language);
  const juz = juzExactly(run.start, run.end);
  if (juz != null) return t('hifz.juz', { defaultValue: "Juz' {{number}}", number: juz });
  const a = ayahAtIndex(run.start);
  const b = ayahAtIndex(run.end);
  const fromStart = a.ayah === 1;
  const toEnd = b.ayah === ayahCount(b.surah);
  if (a.surah === b.surah) return hifzAyahsName(a.surah, a.ayah, b.ayah, t, language);
  // Each end by itself: "Al-Jinn 14 – Al-Muzzammil", not "… Al-Muzzammil 20"
  // when al-Muzzammil is there whole.
  return t('hifz.rangeAcross', {
    defaultValue: '{{from}} – {{to}}',
    from: fromStart ? hifzSurahName(a.surah, language) : `${hifzSurahName(a.surah, language)} ${a.ayah}`,
    to: toEnd ? hifzSurahName(b.surah, language) : `${hifzSurahName(b.surah, language)} ${b.ayah}`,
  });
}

/** The portion of a run that is due soonest: what the row says about when. */
export function hifzRunSoonest(run: HifzRun): HifzPortion {
  return run.portions.reduce((x, p) => (p.due < x.due ? p : x));
}

/** When the portion is next due, as a short note: today, tomorrow, in N days, N days overdue. */
export function hifzDueLabel(p: HifzPortion, today: string, t: TFunction): string {
  const days = daysBetween(today, p.due);
  // Past a week the count is only a debt ("66 days overdue"): it is due, and that is all there is to do about it.
  if (days < -7) return t('hifz.dueToday', 'Due today');
  if (days < 0) return t('hifz.overdue', { defaultValue: '{{count}} days overdue', count: -days });
  if (days === 0) return t('hifz.dueToday', 'Due today');
  if (days === 1) return t('hifz.dueTomorrow', 'Tomorrow');
  return t('hifz.dueIn', { defaultValue: 'In {{count}} days', count: days });
}

/** "37 surahs · 666 ayahs by heart" — two counted halves, so each takes its own plural form. */
export function hifzStockLine(stock: { surahs: number; ayahs: number }, t: TFunction): string {
  const surahs = t('hifz.stockSurahs', { defaultValue: '{{count}} surahs', count: stock.surahs });
  const ayahs = t('hifz.stockAyahs', { defaultValue: '{{count}} ayahs by heart', count: stock.ayahs });
  // Only a stretch of a surah held: "0 surahs" says nothing worth saying.
  return stock.surahs > 0 ? `${surahs} · ${ayahs}` : ayahs;
}

/**
 * What else of this surah is held, outside the sitting on screen (#162).
 *
 * A memorised surah is kept page by page, and each page is revised on its
 * own day: all of al-Jinn held is "1–13" (page 572) and "14–28" (page
 * 573), which can fall due on different days. The sitting's card said
 * "Read Al-Jinn 1–13 over" over a screen showing the whole surah, and
 * read as though the rest had been lost. This names the rest and when it
 * comes round: "14–28 (Tomorrow)". Null when the sitting is all of what is
 * held in the surah.
 */
export function hifzElsewhereInSurah(
  portions: readonly HifzPortion[],
  surah: number,
  sitting: readonly string[],
  today: string,
  t: TFunction,
  language: string,
): string | null {
  const first = ayahIndexOf(surah, 1);
  const last = ayahIndexOf(surah, ayahCount(surah));
  const items = portions
    .filter(p => p.start <= last && p.end >= first && !sitting.includes(p.id))
    .sort((a, b) => a.start - b.start)
    .map(p => {
      const from = ayahAtIndex(Math.max(p.start, first)).ayah;
      const to = ayahAtIndex(Math.min(p.end, last)).ayah;
      const range = from === to ? String(from) : `${from}–${to}`;
      return t('hifz.elsewhereItem', { defaultValue: '{{range}} ({{when}})', range, when: hifzDueLabel(p, today, t) });
    });
  if (items.length === 0) return null;
  return t('hifz.elsewhereInSurah', {
    defaultValue: 'The rest of {{surah}} you know comes round on its own day: {{list}}.',
    surah: hifzSurahName(surah, language),
    list: items.join(', '),
  });
}
