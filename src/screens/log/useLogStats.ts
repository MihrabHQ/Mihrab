import { type JournalEntry, isLogged, computeCurrentStreak, computeLongestStreak, withoutExcused } from '../../journal/journal';
import { type FastEntry, liveFasts } from '../../fasting/fasting';
import type { SunnahLog } from '../../journal/sunnah';
import type { ExcusedFn } from '../../excused/excused';
import { useMemo, useState, useCallback } from 'react';
import { weeksToCover } from '../../practice/historyWeeks';
import { buildStrip } from '../../practice/stripRecord';
import { computePracticeStats } from '../../practice/practiceStats';
import { dateFromKey } from './logScreenParts';

/** The strip of days, how far back it goes, and the counts under it. */
export function useLogStats({
  entries,
  fasts,
  selected,
  today,
  sunnah,
  excused,
}: {
  entries: JournalEntry[];
  fasts: FastEntry[];
  selected: string;
  /** Today's key. The graph and the counts are of this day, and are made again when it turns with the Log left open. */
  today: string;
  sunnah: SunnahLog;
  excused: ExcusedFn;
}) {
  // ── The graph ────────────────────────────────────────────────────────
  /**
   * The oldest day with anything on it, across both stores — the graph is
   * drawn back to this and no further. Fasts count as well as prayers: a
   * Ramadan logged before the journal was ever used is still history.
   */
  const earliestLogged = useMemo(() => {
    let earliest: string | null = null;
    for (const e of entries) {
      if (!isLogged(e)) continue;
      if (earliest === null || e.date < earliest) earliest = e.date;
    }
    for (const f of liveFasts(fasts)) {
      if (earliest === null || f.date < earliest) earliest = f.date;
    }
    return earliest;
  }, [entries, fasts]);

  /**
   * The first day with a PRAYER entry — where the unaccounted marks begin.
   *
   * Deliberately not `earliestLogged`, which counts fasts as well so the
   * grid can reach back to a Ramadan logged before the journal was used.
   * Marking every day since that Ramadan as "not filled in" would be the
   * app inventing an obligation the user never took on.
   */
  const firstPrayerLogged = useMemo(() => {
    let first: string | null = null;
    for (const e of entries) {
      if (!isLogged(e)) continue;
      if (first === null || e.date < first) first = e.date;
    }
    return first;
  }, [entries]);

  /**
   * How far back the graph is drawn.
   *
   * Three inputs, because the graph has to cover everything the user can
   * reach by any route: their first entry, the day they have currently
   * open (the arrows walk into months with nothing logged in them, and a
   * graph that stopped at the first entry left the open day off its own
   * chart), and whatever they have asked for by dragging the grid back.
   */
  const [extraWeeks, setExtraWeeks] = useState(0);
  const spanWeeks =
    Math.max(weeksToCover(earliestLogged), weeksToCover(selected)) + extraWeeks;
  const showMore = useCallback(() => setExtraWeeks(w => w + 26), []);

  const stripDays = useMemo(() => {
    const fasted = new Set(liveFasts(fasts).filter(f => f.completed).map(f => f.date));
    return buildStrip(entries, fasted, dateFromKey(today), spanWeeks, sunnah, firstPrayerLogged, excused);
  }, [entries, fasts, sunnah, spanWeeks, firstPrayerLogged, excused, today]);

  const streak = computeCurrentStreak(entries, new Date(), excused);
  const longestStreak = computeLongestStreak(entries, excused);

  /**
   * The four headline numbers, and the owed list behind the fourth.
   *
   * `now` decides only which calendar month the sunnah rate and the fast
   * count belong to: it is today's, so the 1st is not left on the month
   * before for anyone who left the screen open.
   */
  const stats = useMemo(
    () =>
      computePracticeStats({
        // Owed prayers too: one logged as missed and then excused is not owed.
        entries: withoutExcused(entries, excused),
        fasts,
        sunnah,
        streak,
        bestStreak: longestStreak,
        now: dateFromKey(today),
      }),
    [entries, excused, fasts, sunnah, streak, longestStreak, today],
  );
  return { showMore, stripDays, stats };
}
