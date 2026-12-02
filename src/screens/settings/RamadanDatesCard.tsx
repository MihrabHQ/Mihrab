/**
 * Settings › Prayer times › Ramadan (docs/ramadan-excused-plan.md §4.3,
 * T5): whether the app asks when Ramadan begins and ends, and — from three
 * days before the month until a month after Eid — the two dates in force,
 * each open to correction. The same answers the questions on Today give,
 * from a place someone looks for them when the evening has passed.
 *
 * And how long today's fast check stays on Today after Isha, when the card
 * has turned to the next day (`ramadan/fastCheck.ts`, `carriedFast`).
 *
 * And whose announcement is followed when the user has not answered
 * (`hijri/authorities.ts`, docs/ramadan-excused-plan.md §4.10).
 */
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { inCalendar, useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { useRenderClock } from '../../hooks/useRenderClock';
import { civilDayKey } from '../../hijri/islamicDay';
import { withUserMonthStart, type UserMonthStart } from '../../hijri/userMonthStarts';
import { endChoices, settingsRamadanYear, startChoices } from '../../ramadan/edgeQuestions';
import { daysBetween, ramadanYearFor } from '../../ramadan/ramadanYear';
import { formatCivilDay } from '../../ramadan/formatDay';
import { FAST_CHECK_UNTIL, coerceFastCheckUntil, type FastCheckUntil } from '../../ramadan/fastCheck';
import { RamadanChoiceSheet, type ChoiceSheetQuestion } from '../ramadan/RamadanChoiceSheet';
import {
  ANNOUNCEMENT_AUTHORITIES,
  authorityName,
  coerceAuthoritySetting,
  type AuthoritySetting,
} from '../../hijri/authorities';
import { hijriAnnouncementAuthority } from '../../hijri/calendar';
import { announcedBy } from '../../hijri/effectiveMonthStarts';
import { SettingsGroup, SettingsLinkRow, SettingsToggleRow } from './SettingsGroup';
import { ramadanRows } from '../../ramadan/ramadanSettings';

const CALENDAR = 'calendar';

/** The setting's name; Automatic says whom it follows here, if anyone. */
function authorityLabel(setting: AuthoritySetting, t: TFunction, resolved?: string | null): string {
  if (setting === 'none') return t('settings.announcementNone', 'None, ask me');
  if (setting === 'auto') {
    return resolved
      ? t('settings.announcementAutoWith', { name: resolved, defaultValue: 'Automatic ({{name}})' })
      : t('settings.announcementAuto', 'Automatic');
  }
  return authorityName(setting, t);
}

/** A cut-off's name: the prayer names the app already has, and 00:00 as it is. */
function untilLabel(until: FastCheckUntil, t: TFunction): string {
  if (until === 'civil') return '00:00';
  if (until === 'midnight') return t('prayer.Midnight', 'Islamic Midnight');
  return until === 'isha' ? t('prayer.Isha', 'Isha') : t('prayer.Fajr', 'Fajr');
}

function RamadanDatesCardImpl() {
  const { t, i18n } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings();
  const hijriVersion = useHijriCalendarVersion();
  const [picking, setPicking] = useState<'start' | 'end' | null>(null);
  const [pickingUntil, setPickingUntil] = useState(false);
  const [pickingAuthority, setPickingAuthority] = useState(false);
  const authority = coerceAuthoritySetting(settings.hijriAnnouncementAuthority);
  // Whom Automatic follows here; read with the calendar's version, which
  // moves when the authority in force does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const followed = useMemo(() => inCalendar(hijriVersion, () => hijriAnnouncementAuthority()), [hijriVersion, authority]);
  const until = coerceFastCheckUntil(settings.ramadanFastCheckUntil);
  const lang = i18n.language;
  // The render clock, not `new Date()`: compiled, a clock read here would be
  // kept for the card's life (`hooks/useRenderClock.ts`).
  const clock = useRenderClock();
  const today = civilDayKey(new Date(clock));

  const season = useMemo(() => {
    return inCalendar(hijriVersion, () => {
      const s = settingsRamadanYear(today);
      if (!s) return null;
      const year = ramadanYearFor(s.hijriYear, today, {
        confirmEdges: settings.ramadanConfirmEdges,
        rows: ramadanRows(settings.hijriUserMonthStarts),
      });
      return year ? { ...s, year } : null;
    });
  }, [today, settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion]);

  /** Save an answer, or (null) take this month's answer back. */
  const write = (row: UserMonthStart | null, hijriYear: number, month: 9 | 10) => {
    const rows = row
      ? withUserMonthStart(settings.hijriUserMonthStarts, row)
      : settings.hijriUserMonthStarts.filter(r => !(r.year === hijriYear && r.month === month));
    updateSettings({ hijriUserMonthStarts: rows });
    setPicking(null);
  };

  const question: ChoiceSheetQuestion<string> | null = useMemo(() => {
    if (!season || !picking) return null;
    const date = (ymd: string) => formatCivilDay(ymd, lang);
    const answers =
      picking === 'start'
        ? startChoices(season.calendarStart).map(c => ({
            id: c.start,
            label:
              c.start === season.calendarStart
                ? t('settings.ramadanDateCalendar', { date: date(c.start) })
                : date(c.start),
          }))
        : endChoices(season.year.start).map(c => ({
            id: c.start,
            label: t('settings.ramadanEidAfter', {
              date: date(c.start),
              count: daysBetween(season.year.start, c.start),
            }),
          }));
    return {
      title:
        picking === 'start'
          ? t('settings.ramadanBegins', { year: season.hijriYear })
          : t('events.eidAlFitr', 'Eid al-Fitr'),
      body:
        picking === 'start'
          ? t('settings.ramadanPickStart')
          : t('settings.ramadanPickEid', { eid: t('events.eidAlFitr', 'Eid al-Fitr') }),
      answers: [...answers, { id: CALENDAR, label: t('settings.ramadanUseCalendar') }],
    };
  }, [season, picking, t, lang]);

  const onAnswer = (id: string) => {
    if (!season || !picking) return;
    const month = picking === 'start' ? 9 : 10;
    if (id === CALENDAR) {
      write(null, season.hijriYear, month);
      return;
    }
    write(
      { year: season.hijriYear, month, start: id, confirmed: true, at: new Date().toISOString() },
      season.hijriYear,
      month,
    );
  };

  const y = season?.year;
  // The rows in force, read with the calendar's version (an announcement
  // that arrives moves them), not in render.
  const rowsInForce = useMemo(
    () => inCalendar(hijriVersion, () => ramadanRows(settings.hijriUserMonthStarts)),
    [settings.hijriUserMonthStarts, hijriVersion],
  );
  /** A date in force, and where it comes from: the user, an announcement, the calendar. */
  const dateValue = (date: string, confirmed: boolean, month: 9 | 10) => {
    const by = season && confirmed ? announcedBy(rowsInForce, season.hijriYear, month) : null;
    if (by) {
      return t('settings.ramadanDateAnnounced', {
        date: formatCivilDay(date, lang),
        name: authorityName(by, t),
        defaultValue: '{{date}} · announced by {{name}}',
      });
    }
    return t(confirmed ? 'settings.ramadanDateConfirmed' : 'settings.ramadanDateCalendar', {
      date: formatCivilDay(date, lang),
    });
  };
  const startValue = y ? dateValue(y.start, y.startConfirmed, 9) : '';
  const endValue = y
    ? y.end
      ? dateValue(y.end, y.endConfirmed, 10)
      : t('settings.ramadanEidUndecided')
    : '';

  return (
    <SettingsGroup title={t('settings.ramadanSection', 'Ramadan')}>
      <SettingsToggleRow
        title={t('settings.ramadanConfirmEdges')}
        help={t('settings.ramadanConfirmEdgesHelp')}
        value={settings.ramadanConfirmEdges}
        onValueChange={v => updateSettings({ ramadanConfirmEdges: v })}
      />
      {settings.ramadanConfirmEdges ? (
        <SettingsLinkRow
          title={t('settings.announcementAuthority', 'Follow the announcement of')}
          value={authorityLabel(authority, t, followed ? authorityName(followed, t) : null)}
          onPress={() => setPickingAuthority(true)}
        />
      ) : null}
      {pickingAuthority ? (
        <RamadanChoiceSheet
          question={{
            title: t('settings.announcementAuthority', 'Follow the announcement of'),
            body: t('settings.announcementAuthorityHelp'),
            answers: (['auto', ...ANNOUNCEMENT_AUTHORITIES, 'none'] as AuthoritySetting[]).map(id => ({
              id,
              label: authorityLabel(id, t),
            })),
          }}
          onAnswer={id => {
            updateSettings({ hijriAnnouncementAuthority: coerceAuthoritySetting(id) });
            setPickingAuthority(false);
          }}
          onCancel={() => setPickingAuthority(false)}
        />
      ) : null}
      {season && settings.ramadanConfirmEdges ? (
        <>
          <SettingsLinkRow
            title={t('settings.ramadanBegins', { year: season.hijriYear })}
            value={startValue}
            onPress={() => setPicking('start')}
          />
          <SettingsLinkRow
            title={t('events.eidAlFitr', 'Eid al-Fitr')}
            value={endValue}
            onPress={() => setPicking('end')}
          />
        </>
      ) : null}
      <SettingsLinkRow
        title={t('settings.ramadanFastCheckUntil', 'Today’s fast check stays until')}
        value={untilLabel(until, t)}
        onPress={() => setPickingUntil(true)}
      />
      {pickingUntil ? (
        <RamadanChoiceSheet
          question={{
            title: t('settings.ramadanFastCheckUntil', 'Today’s fast check stays until'),
            body: t('settings.ramadanFastCheckUntilHelp'),
            answers: FAST_CHECK_UNTIL.map(id => ({ id, label: untilLabel(id, t) })),
          }}
          onAnswer={id => {
            updateSettings({ ramadanFastCheckUntil: id });
            setPickingUntil(false);
          }}
          onCancel={() => setPickingUntil(false)}
        />
      ) : null}
      {picking ? (
        <RamadanChoiceSheet question={question} onAnswer={onAnswer} onCancel={() => setPicking(null)} />
      ) : null}
    </SettingsGroup>
  );
}

export const RamadanDatesCard = memo(RamadanDatesCardImpl);
