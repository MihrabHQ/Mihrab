import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '../i18n/dateLocale';
import { useClockFormatter } from './useClockFormatter';

/**
 * A moment, as the reader writes one: the date in the app's language, the
 * time by the app's own clock setting. The phone's default was
 * "12/28/2026, 11:12:34 PM" for everyone.
 */
export function useDateTimeLabel(): (at: string | number | Date, options?: { time?: boolean }) => string {
  const { i18n } = useTranslation();
  const clock = useClockFormatter();
  const language = i18n.language;
  return useCallback(
    (at, { time = true } = {}) => {
      const d = new Date(at);
      if (Number.isNaN(d.getTime())) return '';
      const date = d.toLocaleDateString(dateLocale(language), { day: 'numeric', month: 'short', year: 'numeric' });
      if (!time) return date;
      const two = (n: number) => String(n).padStart(2, '0');
      return `${date}, ${clock(`${two(d.getHours())}:${two(d.getMinutes())}`)}`;
    },
    [language, clock],
  );
}
