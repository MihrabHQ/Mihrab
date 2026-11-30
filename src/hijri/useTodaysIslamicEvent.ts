import { useMemo } from 'react';
import { gregorianToHijri } from './convert';
import { civilDayKey, islamicCivilDate } from './islamicDay';
import { findEventOnHijri, type IslamicEvent } from './events';
import { ODD_NIGHT_DAYS, eidIsUndecided, ramadanDayOfDate } from '../ramadan/ramadanYear';
import { currentRamadanOptions } from '../ramadan/ramadanSettings';
import { useHijriCalendarVersion } from './useHijriCalendarVersion';

/**
 * Returns the Islamic event (if any) for today's Hijri date, plus the
 * Ramadan / Laylat al-Qadr flags consumed by other features (#21 Ramadan
 * countdown, #41 seasonal treatment).
 *
 * Pure derivation from `now` — no React state, no side effects.
 */
export function useTodaysIslamicEvent(now: Date = new Date()): {
  event: IslamicEvent | null;
  hijri: ReturnType<typeof gregorianToHijri>;
  isRamadan: boolean;
  isLaylatAlQadrCandidate: boolean;
} {
  const hijriVersion = useHijriCalendarVersion();
  return useMemo(() => {
    // Today's event, and today begins at maghrib: Laylat al-Qadr is a
    // NIGHT, so an odd night of the last ten that only became "today" at
    // midnight would light up five hours after it began.
    const islamic = islamicCivilDate(now);
    const hijri = gregorianToHijri(islamicCivilDate(now));
    // Ramadan and its nights by the month the user confirmed, not by the
    // calendar's month number (`ramadan/ramadanYear.ts`).
    const day = ramadanDayOfDate(civilDayKey(islamic), currentRamadanOptions(), civilDayKey(now));
    const found = findEventOnHijri(hijri);
    return {
      // Never Eid on the calendar's guess while the app is still asking.
      event:
        found?.id === 'eidAlFitr' && eidIsUndecided(hijri, civilDayKey(now), currentRamadanOptions())
          ? null
          : found,
      hijri,
      isRamadan: day != null,
      isLaylatAlQadrCandidate: day != null && ODD_NIGHT_DAYS.includes(day),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, hijriVersion]);
}
