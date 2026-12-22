/**
 * A Hijri calendar's name in the reader's language: the app's own by the
 * locale files, an authority's by the name mihrab-methods' feed gives it.
 */
import type { TFunction } from 'i18next';
import { feedCalendarName } from './feedCalendars';

const OWN: Record<string, string> = {
  auto: 'Automatic',
  tabular: 'Standard (calculated)',
  mabims: 'Indonesia — Government & NU',
  khgt: 'Indonesia — Muhammadiyah',
};

export function hijriCalendarName(id: string, t: TFunction, language: string): string {
  return id in OWN ? t(`settings.hijriCalendar_${id}`, OWN[id]) : feedCalendarName(id, language) ?? id;
}
