import type { PrayerDayState } from '../../hooks/prayerDayState';
import type { PrayerAppSettings } from '../../settings/types';
import type { JournalEntry } from '../../journal/journal';
import type { FastEntry } from '../../fasting/fasting';
import type { SunnahLog } from '../../journal/sunnah';
import type { ExcusedStore } from '../../excused/excused';
import type { TFunction, i18n } from 'i18next';
import { useIqamahWait } from '../../prayer/useIqamahWait';
import { useMemo, useEffect, useState, useCallback } from 'react';
import { prayedAt, prayedFnFor } from '../../notifications/prayedStore';
import { useRamadanQuestion, edgeQuestionTitle } from '../ramadan/useRamadanQuestion';
import { ramadanAskRequested, takeRamadanAskRequest, onRamadanAskRequest } from '../../ramadan/askRequest';
import { announcedSentence } from '../../ramadan/announcedSentence';
import type { useTodayView } from './useTodayView';

/** What Today says beside the countdown: the wait for the iqamah, Ramadan's question, the odd nights. */
export function useHeroNotes({
  phoneView,
  state,
  settings,
  practiceForHero,
  t,
  i18n,
}: {
  phoneView: ReturnType<typeof useTodayView>['phoneView'];
  state: PrayerDayState;
  settings: PrayerAppSettings;
  practiceForHero: { hydrated: boolean; journal: JournalEntry[]; fasts: FastEntry[]; sunnah: SunnahLog; excused: ExcusedStore; };
  t: TFunction<'translation', undefined>;
  i18n: i18n;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  // The wait for the iqamah, for the hero (`prayer/useIqamahWait.ts`).
  const iqamahNow = useIqamahWait(
    phoneView?.alertYesterday,
    phoneView?.table.today ?? (state.phase === 'ready' ? state.today : undefined),
    phoneView ? phoneView.table.tomorrow : state.phase === 'ready' ? state.tomorrow : undefined,
    state.phase === 'ready' ? state.baseDate : undefined,
  );
  // Not for a prayer already logged as prayed (`prayedStore`): the hero goes
  // back to what comes next, as the iqamah's alert is taken away.
  const iqamahPrayed = useMemo(() => {
    if (!iqamahNow || !settings.clearAlertsWhenPrayed) return false;
    const adhanAt = iqamahNow.at - (settings.iqamahMinutes[iqamahNow.key] ?? 0) * 60_000;
    return prayedAt(prayedFnFor(practiceForHero.journal), iqamahNow.key, adhanAt);
  }, [iqamahNow, settings.clearAlertsWhenPrayed, settings.iqamahMinutes, practiceForHero.journal]);
  const iqamahWait = useMemo(
    () =>
      iqamahNow && !iqamahPrayed
        ? { at: iqamahNow.at, label: t('iqamah.rowName', { prayer: t(`prayer.${iqamahNow.key}`) }) }
        : null,
    [iqamahNow, iqamahPrayed, t],
  );
  /**
   * RAMADAN'S QUESTION, AS A NOTICE (PermissionBanners, `ramadanNote`):
   * asked once for the page, its sheet drawn here, and opened by the
   * notice's button or by a tapped question notification (`askRequest`).
   */
  const ramadanQ = useRamadanQuestion(phoneView?.today ?? (state.phase === 'ready' ? state.today : undefined));
  const { askable: ramadanAskable, open: openRamadanQuestion } = ramadanQ;
  useEffect(() => {
    if (!ramadanAskable) return undefined;
    const take = () => {
      if (ramadanAskRequested() && takeRamadanAskRequest()) openRamadanQuestion();
    };
    take();
    return onRamadanAskRequest(take);
  }, [ramadanAskable, openRamadanQuestion]);
  // The offer of the odd-nights reminder, the same way (OddNightRows, `notice`).
  const [openOddAsk, setOpenOddAsk] = useState<(() => void) | null>(null);
  const onOddAsk = useCallback((open: (() => void) | null) => setOpenOddAsk(() => open), []);
  const oddNightNote = openOddAsk
    ? {
        text: t('ramadan.oddAskTitle', 'The last ten nights are near'),
        action: t('ramadan.rowAnswer', 'Answer'),
        onAction: openOddAsk,
      }
    : null;
  const ramadanNote = ramadanQ.question
    ? {
        text: edgeQuestionTitle(ramadanQ.question, t),
        action: t('ramadan.rowAnswer', 'Answer'),
        onAction: openRamadanQuestion,
        question: true,
      }
    : ramadanQ.announced
      ? {
          text: announcedSentence(ramadanQ.announced, t, i18n.language),
          action: t('ramadan.announcedChange', 'Change'),
          onAction: openRamadanQuestion,
          question: false,
        }
      : null;
  return { iqamahWait, ramadanQ, onOddAsk, oddNightNote, ramadanNote };
}
