/**
 * The fast check on Today's card and its times sheet, in Ramadan: which
 * card day shows it, what a tap does, and the question a tap can ask
 * (`ramadan/fastCheck.ts`). Writes go through `fasting/fastWrites`.
 */
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { usePracticeHistory, dayKey } from '../../practice/practiceStore';
import { fastStateOf, findFastEntry } from '../../fasting/fasting';
import { writeFastCleared, writeFasted, writeNotFasted } from '../../fasting/fastWrites';
import {
  fastCheckMode,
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
  const { settings } = usePrayerSettings();
  const hijriVersion = useHijriCalendarVersion();
  const store = usePracticeHistory();
  const fastExcused = useMemo(() => fastExcusedFn(store.excused), [store.excused]);
  const [asking, setAsking] = useState<{ date: string; answers: readonly Answer[]; today: boolean } | null>(null);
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
      return mode ? pillFor(date, mode) : undefined;
    },
    [logNow, dayClock, opts, pillFor, fastExcused],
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
  ) : null;

  return { fastFor, sheet };
}
