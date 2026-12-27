/**
 * The Ramadan question due now, ready to be asked, and what answering it
 * writes (docs/ramadan-excused-plan.md §4.3). Used by the row on Today;
 * the notifications of T8 open the same sheet.
 *
 * An answer is saved as a row of `hijriUserMonthStarts` through the
 * settings, which hand it to the Hijri calendar on the same save — so
 * every date in the app moves with it at once.
 *
 * An announcement the user follows (§4.10) takes the question away: it is
 * confirmed. Then this says who announced what (`announced`), and the same
 * sheet, opened from "Change", lets the user say otherwise — their own
 * answer wins from then on. While a question is due and the authority has
 * not announced yet, the file is asked for every 15 minutes.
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
import { dueQuestion, printedLastDay, rowForAnswer, type EdgeAnswerId, type EdgeQuestion } from '../../ramadan/edgeQuestions';
import { hijriCalendarName } from '../../hijri/calendarNames';
import { hijriText } from '../../hijri/formatHijriLabel';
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
import { ramadanRows } from '../../ramadan/ramadanSettings';
import { announcedBy, type MonthStartRow } from '../../hijri/effectiveMonthStarts';
import { hijriAnnouncementAuthority } from '../../hijri/calendar';
import { refreshAnnouncements } from '../../hijri/announcements';
import { announcedSentence, type AnnouncedEdge } from '../../ramadan/announcedSentence';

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

/**
 * The question's title. On the day after the 29th, standing on the date the
 * authority printed, it says so — this line is the "not confirmed" beside
 * the date on Today.
 */
export function edgeQuestionTitle(q: EdgeQuestion, t: TFunction): string {
  if (q.kind === 'start') return t('ramadan.askStartTitle', 'Has Ramadan been announced?');
  const printed = q.moment === 'pending' ? printedLastDay(q) : null;
  return printed
    ? t('ramadan.askEndPrintedTitle', {
        date: hijriText(printed.day, printed.month, printed.year),
        defaultValue: '{{date}} by the calendar, not confirmed',
        interpolation: { escapeValue: false },
      })
    : t('ramadan.askEndTitle', 'Eid, or the 30th day?');
}

/** The question in words, for the sheet. */
export function edgeQuestionText(
  q: EdgeQuestion,
  t: TFunction,
  language: string,
): ChoiceSheetQuestion<EdgeAnswerId> {
  const eid = t('events.eidAlFitr', 'Eid al-Fitr');
  const title = edgeQuestionTitle(q, t);
  const printed = printedLastDay(q);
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
      : printed
        ? t(q.moment === 'eve' ? 'ramadan.askEndEvePrintedBody' : 'ramadan.askEndDayPrintedBody', {
            calendar: hijriCalendarName(printed.calendar, t, language),
            date: hijriText(printed.day, printed.month, printed.year),
            interpolation: { escapeValue: false },
          })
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
  const { settings, updateSettings } = usePrayerSettings('hijriUserMonthStarts', 'ramadanConfirmEdges', 'imsakRule');
  const active = useIsActive();
  const hijriVersion = useHijriCalendarVersion();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [active]);

  const { question, announced, watching } = useMemo(() => {
    const dayStart = startOfLocalDay(now);
    const times = {
      maghrib: today?.Maghrib ? eventAt('Maghrib', today, dayStart) : null,
      fajr: today?.Fajr ? combineLocalDateAndTime(dayStart, today.Fajr) : null,
    };
    const rows: MonthStartRow[] = ramadanRows(settings.hijriUserMonthStarts);
    const due = dueQuestion(ramadanToday(now, times, { confirmEdges: settings.ramadanConfirmEdges, rows }));
    // The question the user's own answers alone would leave: the moment an
    // announcement stands in for.
    const ownDue = dueQuestion(
      ramadanToday(now, times, { confirmEdges: settings.ramadanConfirmEdges, rows: settings.hijriUserMonthStarts }),
    );
    const month = ownDue?.kind === 'start' ? 9 : 10;
    const by = ownDue ? announcedBy(rows, ownDue.year.hijriYear, month) : null;
    const row = by ? rows.find(r => r.year === ownDue!.year.hijriYear && r.month === month) : undefined;
    return {
      question: due,
      announced:
        !due && ownDue && by && row
          ? {
              by,
              kind: ownDue.kind,
              date: row.start,
              // "Not announced yet" would lose to the announcement (D16).
              ask: { ...ownDue, answers: ownDue.answers.filter(id => !id.endsWith('not-yet')) },
            }
          : null,
      watching: !!due && hijriAnnouncementAuthority() != null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, today, settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion]);

  // On the evening a question is due, ask the server every 15 minutes while
  // Today is in front (`announcementCheckDue` throttles): an announcement
  // that arrives takes the question away within one poll.
  useEffect(() => {
    if (active && watching) void refreshAnnouncements({ watching: true });
  }, [active, watching, now]);

  /** What the sheet asks: the due question, or the one an announcement answered. */
  const askable: EdgeQuestion | null = question ?? announced?.ask ?? null;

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
    askable?.kind === 'start' && imsakAsked != null && !imsakAsked.includes(askable.year.hijriYear);

  const [open, setOpen] = useState(false);
  const [imsakOpen, setImsakOpen] = useState(false);

  const answer = useCallback(
    (id: EdgeAnswerId) => {
      if (!askable) return;
      const row = rowForAnswer(id, askable.year, new Date().toISOString());
      if (row) {
        updateSettings({ hijriUserMonthStarts: withUserMonthStart(settings.hijriUserMonthStarts, row) });
      }
      if (askImsak) {
        const year = askable.year.hijriYear;
        void updateRamadanAsked(a => ({ ...a, imsakAsked: [...a.imsakAsked, year] })).then(a =>
          setImsakAsked(a.imsakAsked),
        );
      }
      // The same question in the shade, from this evening or the last.
      const todayKey = civilDayKey(new Date());
      void retireAskAlerts([todayKey, addDaysKey(todayKey, -1)]);
      setOpen(false);
    },
    [askable, askImsak, settings.hijriUserMonthStarts, updateSettings],
  );

  const sheetQuestion = useMemo(
    () => {
      if (!open || !askable) return null;
      const text = edgeQuestionText(askable, t, i18n.language);
      // Opened from an announcement: say it, and ask only whether it was
      // different where the user lives.
      if (!question && announced) {
        return {
          ...text,
          title: announcedSentence(announced, t, i18n.language),
          body: t('ramadan.announcedAskBody', 'If what was announced where you live is different, choose it here.'),
        };
      }
      return text;
    },
    [open, askable, question, announced, t, i18n.language],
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

  const openSheet = useCallback(() => {
    setOpen(true);
    // Whatever the throttle says: the user is looking at the question now.
    void refreshAnnouncements({ force: true });
  }, []);

  return {
    question,
    announced: announced as AnnouncedEdge | null,
    askable,
    open: openSheet,
    sheet: { question: sheetQuestion, onAnswer: answer, onCancel: () => setOpen(false), extra: imsakRow },
  };
}
