/**
 * The fast check on Today's card and its times sheet, in Ramadan: which
 * card day shows it, what a tap does, and the question a tap can ask
 * (`ramadan/fastCheck.ts`). Writes go through `fasting/fastWrites`.
 */
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { usePracticeHistory, dayKey } from '../../practice/practiceStore';
import { fastStateOf, findFastEntry, isNoFastDate } from '../../fasting/fasting';
import { fastBalance, makeUpCountsOn } from '../../fasting/balance';
import { writeFastCleared, writeFasted, writeNotFasted } from '../../fasting/fastWrites';
import {
  fastCheckMode,
  voluntaryFastCheckShown,
  fastCheckTap,
  type FastCheckMode,
} from '../../ramadan/fastCheck';
import { formatCivilDay } from '../../ramadan/formatDay';
import type { TimingsMap } from '../../types/prayer';
import { addDays, eventAt, startOfLocalDay } from '../../utils/prayerTimes';
import { RamadanChoiceSheet, type ChoiceSheetQuestion } from '../ramadan/RamadanChoiceSheet';
import { ramadanRows } from '../../ramadan/ramadanSettings';
import { fastExcusedFn } from '../../excused/excusedRamadan';
import { inCalendar, useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';

type Answer = 'fasted' | 'not-fasted';

export function useFastCheck(logNow: Date, dayClock?: string | null) {
  const { t, i18n } = useTranslation();
  const { settings } = usePrayerSettings('ramadanConfirmEdges', 'hijriUserMonthStarts', 'fastCheckOutsideRamadan');
  const hijriVersion = useHijriCalendarVersion();
  const store = usePracticeHistory();
  const fastExcused = useMemo(() => fastExcusedFn(store.excused), [store.excused]);
  const [asking, setAsking] = useState<{ date: string; answers: readonly Answer[]; today: boolean } | null>(null);
  /** Outside Ramadan: "make-up or voluntary?", asked for this date. */
  const [askingKind, setAskingKind] = useState<string | null>(null);
  const opts = useMemo(
    () =>
      inCalendar(hijriVersion, () => ({
        confirmEdges: settings.ramadanConfirmEdges,
        rows: ramadanRows(settings.hijriUserMonthStarts),
      })),
    // hijriVersion: an announcement that arrives moves the rows in force.
    [settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion],
  );

  /** A pill's props for the fast of `date`, at `mode`. */
  const pillFor = useCallback(
    (date: string, mode: FastCheckMode) => {
      const today = dayKey(logNow);
      const state = fastStateOf(findFastEntry(store.fasts, date));
      return {
        state,
        ready: store.hydrated,
        onPress: () => {
          if (!store.hydrated) return;
          const tap = fastCheckTap(mode, state);
          if (tap.kind === 'clear') void writeFastCleared(date);
          else if (tap.kind === 'fasted') void writeFasted(date, 'ramadan');
          else setAsking({ date, answers: tap.answers, today: date === today });
        },
      };
    },
    [logNow, store.fasts, store.hydrated],
  );

  /**
   * The pill outside Ramadan (`fastCheckOutsideRamadan`): a tap marks the
   * day fasted, asking which fast it was when a make-up one would pay a
   * day owed — the Log's own question, and its own rule for asking it.
   */
  const outside = settings.fastCheckOutsideRamadan;
  // The day, not the second: the balance does not move within one.
  const todayKey = dayKey(logNow);
  const makeUp = useMemo(
    () => (outside ? fastBalance(store.fasts, opts, todayKey) : null),
    [outside, store.fasts, opts, todayKey],
  );
  const voluntaryPillFor = useCallback(
    (date: string) => {
      const state = fastStateOf(findFastEntry(store.fasts, date));
      return {
        state,
        ready: store.hydrated,
        onPress: () => {
          if (!store.hydrated) return;
          if (state !== 'blank') void writeFastCleared(date);
          else if (makeUp && makeUpCountsOn(makeUp, date)) setAskingKind(date);
          else void writeFasted(date, 'voluntary');
        },
      };
    },
    [store.fasts, store.hydrated, makeUp],
  );

  /** The `fast` prop for Maghrib's row on the card `offset` days from today. */
  const fastFor = useCallback(
    (key: string, offset: number, dayTimings: TimingsMap) => {
      if (key !== 'Maghrib') return undefined;
      const dayStart = addDays(startOfLocalDay(logNow), offset);
      const date = dayKey(dayStart);
      const today = dayKey(logNow);
      const maghrib = dayTimings.Maghrib ? eventAt('Maghrib', dayTimings, dayStart, dayClock ?? undefined) : null;
      // A day an excused period touches asks nothing about its fast (§4.7).
      const mode = fastCheckMode(date, today, logNow, maghrib, opts, fastExcused(date));
      if (mode) return pillFor(date, mode);
      return outside && voluntaryFastCheckShown(date, today, opts, isNoFastDate(dayStart))
        ? voluntaryPillFor(date)
        : undefined;
    },
    [logNow, dayClock, opts, pillFor, fastExcused, outside, voluntaryPillFor],
  );

  const question: ChoiceSheetQuestion<Answer> | null = asking
    ? {
        title: asking.today
          ? t('ramadan.fastAskTodayTitle', 'Today’s fast')
          : t('ramadan.fastAskDayTitle', { date: formatCivilDay(asking.date, i18n.language) }),
        body: asking.today ? t('ramadan.fastAskTodayBody') : t('ramadan.fastAskDayBody'),
        answers: asking.answers.map(id => ({
          id,
          label:
            id === 'fasted'
              ? t('ramadan.fastCheckFasted', 'Fasted')
              : asking.today
                ? t('ramadan.fastNotToday', 'Not fasting today')
                : t('ramadan.fastNotFasted', 'Not fasted'),
        })),
      }
    : null;

  const onAnswer = useCallback(
    (id: Answer) => {
      if (!asking) return;
      if (id === 'fasted') void writeFasted(asking.date, 'ramadan');
      else void writeNotFasted(asking.date);
      setAsking(null);
    },
    [asking],
  );

  const sheet = asking ? (
    <RamadanChoiceSheet question={question} onAnswer={onAnswer} onCancel={() => setAsking(null)} />
  ) : askingKind ? (
    <RamadanChoiceSheet
      question={{
        title: t('fasting.kindTitle', 'Which fast was it?'),
        body: t('fasting.kindBody'),
        answers: [
          { id: 'qadha' as const, label: t('fasting.kindQadha', 'A make-up fast') },
          { id: 'voluntary' as const, label: t('fasting.kindVoluntary', 'A voluntary fast') },
        ],
      }}
      onAnswer={kind => {
        void writeFasted(askingKind, kind);
        setAskingKind(null);
      }}
      onCancel={() => setAskingKind(null)}
    />
  ) : null;

  return { fastFor, sheet };
}
