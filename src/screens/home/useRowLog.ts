import { type QuickLog, type PassedPrayerAnswer, quickLogPhase } from '../../journal/quickLog';
import type { JournalPrayer, LoggedStatus } from '../../journal/journal';
import type { ExcusedPeriod, Slot } from '../../excused/excused';
import type { TimingsMap } from '../../types/prayer';
import type { JamOffer } from '../../journal/jam';
import type { TFunction } from 'i18next';
import { useState, useRef, useCallback, useEffect } from 'react';
import { addDays, startOfLocalDay } from '../../utils/prayerTimes';
import { dayKey } from '../../practice/practiceStore';

/** How long the day line carries an answer to a tap it could not record. */
const HINT_MS = 2600;

/** A tap on a row's circle: the prayer logged, the question for one that has passed, the word that says so. */
export function useRowLog({
  quickLog,
  excusedPeriodAt,
  openExcusedPeriod,
  dayAt,
  dayClock,
  offerJam,
  jam,
  t,
}: {
  quickLog: QuickLog;
  excusedPeriodAt: (date: string, prayer: JournalPrayer) => ExcusedPeriod | null;
  openExcusedPeriod: (id: string, at: Slot | null) => void;
  dayAt: (offset: number) => TimingsMap | undefined;
  dayClock: string | undefined;
  offerJam: (prayer: JournalPrayer, day: Date, status: LoggedStatus | null, inOwnWindow: boolean) => void;
  jam: { offer: JamOffer | null; show: (next: JamOffer | null) => void; };
  t: TFunction<'translation', undefined>;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * The question a tap on a passed prayer opens — see quickLog.ts. Holds
   * the prayer and the day it is about; the sheet reads the labels off it
   * and `answerPassed` writes the answer to that day.
   */
  const [question, setQuestion] = useState<{
    prayer: JournalPrayer;
    offset: number;
    /** What may be answered at this moment, and which question fits — #40. */
    answers: readonly PassedPrayerAnswer[];
    secondOpen: boolean;
  } | null>(null);
  /**
   * The answer to a tap that could not be recorded — shown under the day,
   * in the line the Hijri date sits on, for a moment.
   *
   * A check whose prayer has not come cannot record anything; it used to
   * take no press at all, which is a control that looks live and does
   * nothing, and it was reported as exactly that. It takes the press now
   * and says why — and at one in the morning, when none of today's
   * prayers has come, the way to yesterday is the chevron beside it.
   */
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((message: string) => {
    setHint(message);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), HINT_MS);
  }, []);
  useEffect(
    () => () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );
  const notYet = useCallback(() => say(t('journal.notYet', 'Not yet — its time has not come')), [say, t]);
  const toggleLog = useCallback(
    async (prayer: JournalPrayer, dayTimings: TimingsMap, offset: number) => {
      const day = addDays(startOfLocalDay(new Date()), offset);
      // Excused: the tap is about the period, not the prayer.
      if (quickLog.excusedOn(prayer, day)) {
        const period = excusedPeriodAt(dayKey(day), prayer);
        if (period) openExcusedPeriod(period.id, { date: dayKey(day), prayer });
        return;
      }
      const options = { day, tomorrow: dayAt(offset + 1), clock: dayClock };
      const wasLogged = quickLog.statusOf(prayer, day) != null;
      const phaseBefore = quickLogPhase(prayer, dayTimings, new Date(), options.tomorrow, day, dayClock);
      const outcome = await quickLog.toggle(prayer, dayTimings, options);
      if (outcome === 'written') {
        // Ticked in its own window: offer the prayer it can be joined with.
        // Un-ticked: its offer goes with it.
        if (!wasLogged && offset === 0) offerJam(prayer, day, 'on-time', phaseBefore === 'in-window');
        else if (wasLogged && jam.offer?.with === prayer) jam.show(null);
      }
      if (outcome === 'nothing') {
        // The one reason a tap is refused that the reader can act on: the
        // prayer has not come. (An unread journal takes no press at all.)
        if (
          quickLogPhase(prayer, dayTimings, new Date(), options.tomorrow, day, dayClock) ===
          'not-yet'
        ) {
          notYet();
        }
        return;
      }
      if (outcome !== 'ask') return;
      const { phase, answers } = quickLog.askedAt(prayer, dayTimings, options);
      // A set that came back empty would be a sheet with nothing on it:
      // the phase changed under the tap (the boundary fell between the
      // two reads), and doing nothing is better than an empty card.
      if (!answers.length) return;
      setQuestion({
        prayer,
        offset,
        answers,
        secondOpen: phase === 'after-first',
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quickLog, dayAt, notYet, dayClock, offerJam, jam.offer, jam.show, excusedPeriodAt, openExcusedPeriod],
  );
  const answerPassed = useCallback(
    (status: PassedPrayerAnswer) => {
      const q = question;
      setQuestion(null);
      if (!q) return;
      const day = addDays(startOfLocalDay(new Date()), q.offset);
      void quickLog.record(q.prayer, day, status);
      // The Mālikī second window is still the prayer's own time (#40).
      if (q.offset === 0) offerJam(q.prayer, day, status, q.secondOpen);
    },
    [question, quickLog, offerJam],
  );
  const dismissQuestion = useCallback(() => setQuestion(null), []);
  return { question, hint, toggleLog, answerPassed, dismissQuestion, notYet };
}
