import type { PrayerAppSettings } from '../../settings/types';
import type { QuickLog } from '../../journal/quickLog';
import type { TimingsMap } from '../../types/prayer';
import { coerceTodayTurn } from '../../prayer/todayTurn';
import { startOfLocalDay } from '../../utils/prayerTimes';
import { useIsActive } from '../../hooks/useIsActive';
import { useState, useEffect, useMemo } from 'react';
import { ishaChosenTimeEnd, dayTurnsAt } from '../../prayer/dayRollover';

/** Whether today is over (its ʿIshāʾ prayed and past), and the day the card then opens on. */
export function useSpentDay({
  settings,
  renderClock,
  quickLog,
  week,
  dayClock,
  landingRef,
  setSpentTick,
  spentTick,
}: {
  settings: Pick<PrayerAppSettings, 'todayTurn'>;
  renderClock: number;
  quickLog: QuickLog;
  week: TimingsMap[];
  dayClock: string | undefined;
  landingRef: React.RefObject<number>;
  setSpentTick: React.Dispatch<React.SetStateAction<number>>;
  spentTick: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * ── NOT THE MOMENT ʿISHĀʾ BEGINS ─────────────────────────────────────
   *
   * Turning when the last row came took ʿIshāʾ's row, and its check, off the
   * screen just as ʿIshāʾ became the prayer to pray. The page now waits for
   * what the reader chose in Settings › Prayer times (`todayTurn`): by
   * default until ʿIshāʾ is logged or its chosen time is over
   * (`dayTurnsAt`, `ishaChosenTimeEnd`).
   *
   * Logged as of the last time the page was put in front of someone, not
   * live: a tap on ʿIshāʾ's check that slid the table to tomorrow under the
   * finger would take the tick away before it was seen, and the way to
   * undo it with it. The hero answers at once (below); the table turns the
   * next time the page is opened.
   */
  const todayTurn = coerceTodayTurn(settings.todayTurn);
  const todayStart = startOfLocalDay(new Date(renderClock));
  const ishaDoneNow =
    quickLog.hydrated &&
    (quickLog.statusOf('Isha', todayStart) != null || quickLog.excusedOn('Isha', todayStart));
  const active = useIsActive();
  const [ishaDoneAtFocus, setIshaDoneAtFocus] = useState(ishaDoneNow);
  useEffect(() => {
    if (active) setIshaDoneAtFocus(ishaDoneNow);
    // Read when the page comes in front, or the journal is first read —
    // never on the reader's own tap (above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, quickLog.hydrated]);
  const ishaEnd = useMemo(
    () => ishaChosenTimeEnd(week[0] ?? {}, week[1], startOfLocalDay(new Date()), dayClock),
    [week, dayClock],
  );
  const lastToday = useMemo(
    () => dayTurnsAt(todayTurn, week[0] ?? {}, week[1], startOfLocalDay(new Date()), ishaDoneAtFocus, dayClock),
    [todayTurn, week, ishaDoneAtFocus, dayClock],
  );
  /**
   * Only with a tomorrow to land on. A one-day week — the offline cache
   * down to its last day — has nowhere to go, and a card that landed on a
   * page it did not have would be blank.
   */
  const spent =
    week.length > 1 && lastToday != null && renderClock > lastToday.getTime();
  const landing = spent ? 1 : 0;
  landingRef.current = landing;
  /**
   * One timeout to the last time of the day, so the turn happens AT it
   * rather than at whatever else next re-renders the card. The same shape
   * as the Mālikī boundary tick below, and for the same reason: the card
   * carries no per-second clock and this does not add one.
   */
  useEffect(() => {
    // The turn, and ʿIshāʾ's end: the hero counts to that until it comes.
    const nowMs = Date.now();
    const ahead = [lastToday, ishaEnd]
      .map(d => (d ? d.getTime() - nowMs : -1))
      .filter(ms => ms > 0);
    if (!ahead.length) return undefined;
    const id = setTimeout(
      () => setSpentTick(n => n + 1),
      Math.min(Math.min(...ahead) + 250, 0x7fffffff),
    );
    return () => clearTimeout(id);
  }, [lastToday, ishaEnd, spentTick, setSpentTick]);
  return { todayTurn, ishaDoneNow, ishaEnd, spent, landing };
}
