import { dateLocale } from '../i18n/dateLocale';

/**
 * A civil date as the Ramadan questions print it: "Sunday 7 February",
 * in the app's language, with Latin digits — the app never prints a date
 * in one digit system beside times in another (ARCHITECTURE.md, clock
 * times).
 */
export function formatCivilDay(ymd: string, language: string): string {
  const [y = NaN, m = NaN, d] = ymd.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  try {
    return new Intl.DateTimeFormat(dateLocale(language), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return ymd;
  }
}
