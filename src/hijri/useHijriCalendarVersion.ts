/**
 * Re-render when the user picks another Hijri calendar or adjustment.
 *
 * A Hijri date is computed from the date alone, so a `useMemo` keyed on the
 * date would keep the old calendar's answer: list this among its
 * dependencies. The same counter-snapshot pattern as `useIslamicDay`.
 */
import { useSyncExternalStore } from 'react';

import { hijriCalendarVersion, subscribeHijriCalendar } from './calendar';
import { hijriDayStartVersion, subscribeHijriDayStart } from './hijriDayStart';

/**
 * Also when the Hijri date NOW may have moved without the calendar moving:
 * the "date changes at maghrib" setting, and maghrib passing while it is on
 * (`hijri/hijriDayStart`). Every screen that prints a Hijri date already
 * listens here, so the boundary reaches all of them through one hook. The
 * two counters only ever grow, so their sum changes whenever either does.
 */
function subscribe(listener: () => void): () => void {
  const a = subscribeHijriCalendar(listener);
  const b = subscribeHijriDayStart(listener);
  return () => {
    a();
    b();
  };
}

function snapshot(): number {
  return hijriCalendarVersion() + hijriDayStartVersion();
}

export function useHijriCalendarVersion(): number {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * Read something that depends on the Hijri calendar, in a way the React
 * Compiler can see.
 *
 * The calendar is module state (`hijri/calendar.ts`): `gregorianToHijri`,
 * `ramadanToday`, `ramadanRows` and their like take no calendar argument.
 * In a file the compiler builds (`babel.reactCompiler.js`), it works out a
 * computation's dependencies from what the code reads, and a version that
 * is only named in a `useMemo` dependency list is not read — so it was
 * dropped, and the Ramadan card kept "Suhoor" on screen after "Eid is
 * tomorrow" until its next clock tick. Passing the version here makes it an
 * input of the call:
 *
 *     const version = useHijriCalendarVersion();
 *     const r = useMemo(() => inCalendar(version, () => ramadanToday(…)), […]);
 *
 * `__tests__/hijriVersionCompiled.test.ts` holds every compiled file to it.
 */
export function inCalendar<T>(_version: number, read: () => T): T {
  return read();
}
