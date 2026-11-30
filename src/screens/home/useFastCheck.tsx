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
import { fastCheckMode, fastCheckTap } from '../../ramadan/fastCheck';
import { formatCivilDay } from '../../ramadan/formatDay';
import type { TimingsMap } from '../../types/prayer';
import { addDays, eventAt, startOfLocalDay } from '../../utils/prayerTimes';
import { RamadanChoiceSheet, type ChoiceSheetQuestion } from '../ramadan/RamadanChoiceSheet';

type Answer = 'fasted' | 'not-fasted';

export function useFastCheck(logNow: Date, dayClock?: string | null) {
  const { t, i18n } = useTranslation();
  const { settings } = usePrayerSettings();
  const store = usePracticeHistory();
  const [asking, setAsking] = useState<{ date: string; answers: readonly Answer[]; today: boolean } | null>(null);
  const opts = useMemo(
    () => ({ confirmEdges: settings.ramadanConfirmEdges, rows: settings.hijriUserMonthStarts }),
    [settings.ramadanConfirmEdges, settings.hijriUserMonthStarts],
  );

  /** The `fast` prop for Maghrib's row on the card `offset` days from today. */
  const fastFor = useCallback(
    (key: string, offset: number, dayTimings: TimingsMap) => {
      if (key !== 'Maghrib') return undefined;
      const dayStart = addDays(startOfLocalDay(logNow), offset);
      const date = dayKey(dayStart);
      const today = dayKey(logNow);
      const maghrib = dayTimings.Maghrib ? eventAt('Maghrib', dayTimings, dayStart, dayClock ?? undefined) : null;
      // `excused` joins here in T14.
      const mode = fastCheckMode(date, today, logNow, maghrib, opts);
      if (!mode) return undefined;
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
    [logNow, dayClock, opts, store.fasts, store.hydrated],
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
