/**
 * Shared Hijri date label, e.g. "12 Dhul-Qa'dah 1447".
 *
 * Uses the tabular Umm al-Qura conversion (`gregorianToHijri`) and localises the
 * month name through i18n (`hijri.month_<n>`), falling back to the English table
 * when a locale is missing the key. One source of truth for the home cards and
 * the Live Activity.
 */
import i18n from '../i18n';
import { gregorianToHijri } from './convert';
import { findEventOnHijri, type IslamicEvent } from './events';
import { civilDayKey } from './islamicDay';
import { hijriCivilDate, hijriDateFromMaghrib } from './hijriDayStart';
import { undecidedLastDay } from '../ramadan/ramadanYear';
import { currentRamadanOptions } from '../ramadan/ramadanSettings';
import type { TextKey } from '../i18n/textKey';

const HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  'Rabi I',
  'Rabi II',
  'Jumada I',
  'Jumada II',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhul-Qa'dah",
  'Dhul-Hijjah',
] as const;

/** Arabic-Indic digits, so the Hijri date reads fully in Arabic (١٢ محرم ١٤٤٧)
 *  when the app language is Arabic — the Hijri calendar is an Arabic system. */
const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
function toArabicIndic(n: number): string {
  return String(n).replace(/\d/g, c => ARABIC_INDIC[Number(c)] ?? c);
}

/** A Hijri day in words, in the reader's language: "30 Ramadan 1448". */
export function hijriText(dayN: number, monthN: number, yearN: number): string {
  const monthKey: string = `hijri.month_${monthN}`;
  const month = i18n.exists(monthKey)
    ? i18n.t(monthKey as TextKey)
    : HIJRI_MONTHS_EN[monthN - 1];
  const arabic = (i18n.language || '').slice(0, 2) === 'ar';
  const day = arabic ? toArabicIndic(dayN) : String(dayN);
  const year = arabic ? toArabicIndic(yearN) : String(yearN);
  return `${day} ${month} ${year}`;
}

/**
 * `d`'s Hijri date — except on the day after the 29th of Ramadan while the
 * app is still asking whether it is the 30th or Eid, which is named both
 * ways ("30 Ramadan 1449 or 1 Shawwal 1449"): either alone would be the app
 * answering the question it has just asked (`undecidedLastDay`).
 */
export function formatHijriLabel(d: Date, now: Date = new Date()): string {
  const pending = undecidedLastDay(civilDayKey(d), civilDayKey(now), currentRamadanOptions());
  if (pending) {
    return i18n.t('ramadan.pendingDate', {
      ramadan: hijriText(30, 9, pending.hijriYear),
      shawwal: hijriText(1, 10, pending.hijriYear),
      defaultValue: '{{ramadan}} or {{shawwal}}',
      interpolation: { escapeValue: false },
    });
  }
  const h = gregorianToHijri(d);
  return hijriText(h.day, h.month, h.year);
}

/**
 * `d`'s Hijri date for a surface that is written now and read ON that day —
 * the widgets' week, the live notification's days ahead: said as it will be
 * said then. Asked as of now, the day after the 29th of Ramadan is "the 30th
 * or 1 Shawwal" for as long as nobody opens the app, although the date the
 * authority printed stands from that day's midnight (`ramadan/ramadanYear`).
 *
 * As of now all the same where the date changes at Maghrib: the day's label
 * is then read from the evening before, and that evening it is undecided.
 */
export function formatHijriLabelOnItsDay(d: Date): string {
  const now = new Date();
  return formatHijriLabel(d, !hijriDateFromMaghrib() && d.getTime() > now.getTime() ? d : now);
}

/**
 * The Hijri date NOW: `formatHijriLabel` of today, or of tomorrow once
 * maghrib has passed and the date is set to change then
 * (`hijri/hijriDayStart`). For a line that answers "what is the date?";
 * a line that labels a civil day keeps `formatHijriLabel`.
 *
 * On the evening of the 29th of Ramadan, still unanswered, this is the
 * pending day's "30 Ramadan or 1 Shawwal": the night of doubt, named as
 * what it is.
 */
export function formatHijriNow(now: Date = new Date()): string {
  return formatHijriLabel(hijriCivilDate(now), now);
}

/** `lng`: a language other than the app's, for a sheet made in it (`ensureLanguage` first). */
function hijriMonthName(monthN: number, lng: string): string {
  const key: string = `hijri.month_${monthN}`;
  return (i18n.exists(key, { lng }) ? i18n.t(key as TextKey, { lng }) : HIJRI_MONTHS_EN[monthN - 1]) ?? '';
}
const digits = (n: number, lng: string) => (lng.slice(0, 2) === 'ar' ? toArabicIndic(n) : String(n));

/**
 * `d`'s Hijri day and month without the year, for a table that has the year
 * over it: "17 Rajab". The day still being asked about (see above) is given
 * both ways, "30 / 1 Shawwal".
 */
export function hijriDayMonth(d: Date, now: Date = new Date(), lng: string = i18n.language || 'en'): { text: string; number: string; day: number; month: string } {
  if (undecidedLastDay(civilDayKey(d), civilDayKey(now), currentRamadanOptions())) {
    const month = hijriMonthName(10, lng);
    const number = `${digits(30, lng)} / ${digits(1, lng)}`;
    return { text: `${number} ${month}`, number, day: 30, month };
  }
  const h = gregorianToHijri(d);
  const month = hijriMonthName(h.month, lng);
  const number = digits(h.day, lng);
  return { text: `${number} ${month}`, number, day: h.day, month };
}

/**
 * The Islamic date a day is, if it is one of the app's listed ones
 * (`events.ts`), on the calendar in use — the same reckoning as
 * `hijriDayMonth`, so a mark in the month's table is on the day whose Hijri
 * date reads so. None on the day Ramadan's end is still undecided: that day
 * is "30 / 1", and calling it Eid would answer the question for the reader.
 */
export function islamicEventOn(d: Date, now: Date = new Date()): IslamicEvent | null {
  if (undecidedLastDay(civilDayKey(d), civilDayKey(now), currentRamadanOptions())) return null;
  const h = gregorianToHijri(d);
  return findEventOnHijri({ year: h.year, month: h.month, day: h.day });
}

/** The Hijri months two dates run through: "Jumada II – Rajab 1448". */
export function hijriMonthSpan(from: Date, to: Date, lng: string = i18n.language || 'en'): string {
  const a = gregorianToHijri(from);
  const b = gregorianToHijri(to);
  const end = `${hijriMonthName(b.month, lng)} ${digits(b.year, lng)}`;
  if (a.month === b.month && a.year === b.year) return end;
  return `${hijriMonthName(a.month, lng)}${a.year === b.year ? '' : ` ${digits(a.year, lng)}`} – ${end}`;
}
