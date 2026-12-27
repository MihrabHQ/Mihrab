/**
 * When the Today page moves on to tomorrow's times (`prayer/todayTurn.ts`).
 *
 * On the Prayer times page because it is a question about the day's times:
 * which day's table the page opens on in the evening. One row saying what
 * happens now, and a sheet of the three choices, each with the line that
 * says what it does — the same shape as Ishrāq's rule on Additional times.
 */
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { coerceTodayTurn, TODAY_TURNS, type TodayTurn } from '../../prayer/todayTurn';
import { SettingsGroup, SettingsLinkRow } from './SettingsGroup';

/** The choice's name, as the row's value and the sheet's title line. */
export function todayTurnLabel(turn: TodayTurn, t: TFunction): string {
  switch (turn) {
    case 'isha-begins':
      return t('settings.todayTurn_ishaBegins', 'When Isha begins');
    case 'midnight':
      return t('settings.todayTurn_midnight', 'At midnight');
    default:
      return t('settings.todayTurn_ishaDone', 'When Isha is done');
  }
}

/** What it does — the line under each choice, and under the row. */
export function todayTurnHelp(turn: TodayTurn, t: TFunction, maliki: boolean): string {
  switch (turn) {
    case 'isha-begins':
      return t('settings.todayTurn_ishaBeginsHelp', "Tomorrow's times as soon as Isha comes in.");
    case 'midnight':
      return t('settings.todayTurn_midnightHelp', "Today's times until the date changes at midnight.");
    default:
      return maliki
        ? t(
            'settings.todayTurn_ishaDoneMalikiHelp',
            "Once Isha is logged, or when its first time ends. Until then the countdown shows when Isha's first time ends.",
          )
        : t(
            'settings.todayTurn_ishaDoneHelp',
            'Once Isha is logged, or at Islamic midnight. Until then the countdown shows when Isha ends.',
          );
  }
}

function TodayTurnCardImpl() {
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('todayTurn', 'malikiSecondTimesEnabled');
  const [open, setOpen] = useState(false);
  const turn = coerceTodayTurn(settings.todayTurn);
  const maliki = settings.malikiSecondTimesEnabled === true;
  return (
    <>
      <SettingsGroup>
        <SettingsLinkRow
          testID="today-turn"
          title={t('settings.todayTurn', "Move to tomorrow's times")}
          value={todayTurnLabel(turn, t)}
          help={todayTurnHelp(turn, t, maliki)}
          onPress={() => setOpen(true)}
        />
      </SettingsGroup>
      <ChoiceSheet
        visible={open}
        title={t('settings.todayTurn', "Move to tomorrow's times")}
        choices={TODAY_TURNS.map(id => ({
          id,
          title: todayTurnLabel(id, t),
          subtitle: todayTurnHelp(id, t, maliki),
          onPress: () => updateSettings({ todayTurn: id }),
        }))}
        note={t(
          'settings.todayTurnNote',
          'The Today page never moves on before its last time has come, and you can always swipe back to today.',
        )}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export const TodayTurnCard = memo(TodayTurnCardImpl);
