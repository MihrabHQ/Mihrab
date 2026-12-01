/**
 * The Ramadan question due now, ready to be asked, and what answering it
 * writes (docs/ramadan-excused-plan.md §4.3). Used by the row on Today;
 * the notifications of T8 open the same sheet.
 *
 * An answer is saved as a row of `hijriUserMonthStarts` through the
 * settings, which hand it to the Hijri calendar on the same save — so
 * every date in the app moves with it at once.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useIsActive } from '../../hooks/useIsActive';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { withUserMonthStart } from '../../hijri/userMonthStarts';
import { dueQuestion, rowForAnswer, type EdgeAnswerId, type EdgeQuestion } from '../../ramadan/edgeQuestions';
import { addDaysKey, civilFirstDayOf, ramadanToday } from '../../ramadan/ramadanYear';
import { calendarGregorianToHijri } from '../../hijri/convert';
import { readRamadanAsked, updateRamadanAsked } from '../../ramadan/ramadanAsked';
import { retireAskAlerts } from '../../notifications/ramadanAlertIds';
import { civilDayKey } from '../../hijri/islamicDay';
import { formatCivilDay } from '../../ramadan/formatDay';
import type { TimingsMap } from '../../types/prayer';
import { combineLocalDateAndTime, eventAt, startOfLocalDay } from '../../utils/prayerTimes';
import { typeStyle } from '../../theme/typography';
import { ImsakRuleModal, imsakRuleLabel } from '../settings/ImsakRuleModal';
import { choiceSheetStyles, type ChoiceSheetQuestion } from './RamadanChoiceSheet';

const ANSWER_KEYS: Record<EdgeAnswerId, [string, string]> = {
  'start-tomorrow': ['ramadan.answerStartTomorrow', 'Yes, it begins tomorrow'],
  'start-today-early': ['ramadan.answerStartTodayEarly', 'It began today'],
  'start-not-yet': ['ramadan.answerNotYet', 'Not announced yet'],
  'start-began-today': ['ramadan.answerBeganToday', 'Yes, it began today'],
  'start-begins-tomorrow': ['ramadan.answerBeginsTomorrow', 'No, it begins tomorrow'],
  'end-eid-tomorrow': ['ramadan.answerEidTomorrow', 'Eid is tomorrow'],
  'end-thirtieth-tomorrow': ['ramadan.answerThirtiethTomorrow', 'Tomorrow is the 30th'],
  'end-not-yet': ['ramadan.answerNotYet', 'Not announced yet'],
  'end-eid-today': ['ramadan.answerEidToday', 'Today is Eid'],
  'end-thirtieth-today': ['ramadan.answerThirtiethToday', 'Today is the 30th'],
};

export function edgeAnswerLabel(id: EdgeAnswerId, t: TFunction): string {
  const [key, fallback] = ANSWER_KEYS[id];
  return t(key, fallback);
}

/** The question in words, for the sheet. */
export function edgeQuestionText(
  q: EdgeQuestion,
  t: TFunction,
  language: string,
): ChoiceSheetQuestion<EdgeAnswerId> {
  const eid = t('events.eidAlFitr', 'Eid al-Fitr');
  const title =
    q.kind === 'start'
      ? t('ramadan.askStartTitle', 'Has Ramadan been announced?')
      : t('ramadan.askEndTitle', 'Eid, or the 30th day?');
  // After a "not announced yet" the first day in force is our placeholder,
  // not the calendar's, and "the calendar puts it tomorrow" is untrue.
  const calendarStart = civilFirstDayOf(q.year.hijriYear, 9, calendarGregorianToHijri);
  const afterNotYet = q.kind === 'start' && !q.year.startConfirmed && calendarStart != null && q.year.start !== calendarStart;
  const body =
    q.kind === 'start'
      ? afterNotYet
        ? t('ramadan.askStartAgainBody', 'Ramadan was not announced yesterday evening. Has it been announced now?')
        : q.moment === 'eve'
          ? t('ramadan.askStartEveBody', { date: formatCivilDay(q.year.start, language) })
          : t('ramadan.askStartDayBody')
      : q.moment === 'eve'
        ? t('ramadan.askEndEveBody', { eid })
        : t('ramadan.askEndPendingBody', { eid });
  return { title, body, answers: q.answers.map(id => ({ id, label: edgeAnswerLabel(id, t) })) };
}

/**
 * The due question for Today's card, ticking once a minute so it appears
 * at Maghrib without anything else re-rendering.
 */
export function useRamadanQuestion(today: TimingsMap | undefined) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const { settings, updateSettings } = usePrayerSettings();
  const active = useIsActive();
  const hijriVersion = useHijriCalendarVersion();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [active]);

  const question = useMemo(() => {
    const dayStart = startOfLocalDay(now);
    const r = ramadanToday(
      now,
      {
        maghrib: today?.Maghrib ? eventAt('Maghrib', today, dayStart) : null,
        fajr: today?.Fajr ? combineLocalDateAndTime(dayStart, today.Fajr) : null,
      },
      { confirmEdges: settings.ramadanConfirmEdges, rows: settings.hijriUserMonthStarts },
    );
    return dueQuestion(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, today, settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion]);

  // The Imsak choice rides on the start question once a year.
  const [imsakAsked, setImsakAsked] = useState<number[] | null>(null);
  useEffect(() => {
    let live = true;
    void readRamadanAsked().then(a => live && setImsakAsked(a.imsakAsked));
    return () => {
      live = false;
    };
  }, []);
  const askImsak =
    question?.kind === 'start' && imsakAsked != null && !imsakAsked.includes(question.year.hijriYear);

  const [open, setOpen] = useState(false);
  const [imsakOpen, setImsakOpen] = useState(false);

  const answer = useCallback(
    (id: EdgeAnswerId) => {
      if (!question) return;
      const row = rowForAnswer(id, question.year, new Date().toISOString());
      if (row) {
        updateSettings({ hijriUserMonthStarts: withUserMonthStart(settings.hijriUserMonthStarts, row) });
      }
      if (askImsak) {
        const year = question.year.hijriYear;
        void updateRamadanAsked(a => ({ ...a, imsakAsked: [...a.imsakAsked, year] })).then(a =>
          setImsakAsked(a.imsakAsked),
        );
      }
      // The same question in the shade, from this evening or the last.
      const todayKey = civilDayKey(new Date());
      void retireAskAlerts([todayKey, addDaysKey(todayKey, -1)]);
      setOpen(false);
    },
    [question, askImsak, settings.hijriUserMonthStarts, updateSettings],
  );

  const sheetQuestion = useMemo(
    () => (open && question ? edgeQuestionText(question, t, i18n.language) : null),
    [open, question, t, i18n.language],
  );

  const imsakRow = askImsak ? (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('settings.imsakRule', 'Imsak')}: ${imsakRuleLabel(settings.imsakRule, t)}`}
        onPress={() => setImsakOpen(true)}
        style={({ pressed }) => [choiceSheetStyles.row, pressed && { backgroundColor: palette.controlBg }]}>
        <Text style={[typeStyle('footnote'), { color: palette.muted }]}>{t('settings.imsakRule', 'Imsak')}</Text>
        <Text style={[typeStyle('callout'), { color: palette.accent }]}>{imsakRuleLabel(settings.imsakRule, t)}</Text>
      </Pressable>
      {imsakOpen ? (
        <ImsakRuleModal
          visible
          current={settings.imsakRule}
          palette={palette}
          onSelect={rule => updateSettings({ imsakRule: rule })}
          onClose={() => setImsakOpen(false)}
        />
      ) : null}
    </>
  ) : null;

  return {
    question,
    open: () => setOpen(true),
    sheet: { question: sheetQuestion, onAnswer: answer, onCancel: () => setOpen(false), extra: imsakRow },
  };
}
