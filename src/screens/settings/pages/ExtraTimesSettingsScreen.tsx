/**
 * Settings → Prayer times → Additional times.
 *
 * The moments that are not one of the five, each gating one entry across
 * the prayer table, the notifications, the home-screen widget and the
 * Live Activity at once. They sit behind their own row rather than under
 * the prayer alerts because they are not alerts: a switch here changes
 * what the app SHOWS, and only then what it announces — which is why
 * they stay usable with the master alerts toggle off. And it is why the
 * page is under Prayer times: it was under Notifications, where someone
 * looking for "show sunrise in the table" had no reason to go. The log
 * prompt that shared the page is a notification and stayed behind
 * (`LogRemindersGroup`).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ChoiceSheet } from '../../../components/ui/ChoiceSheet';
import { useNotificationsSettings } from '../../../context/PrayerSettingsContext';
import { ISHRAQ_MINUTES, ISHRAQ_RULES, type IshraqRule } from '../../../prayer/ishraqTime';
import { SettingsGroup, SettingsLinkRow, SettingsToggleRow } from '../SettingsGroup';
import { SettingsPage } from '../SettingsPage';
import type { TextKey } from '../../../i18n/textKey';

/** How a rule reads: "Sun 5° above the horizon", "20 minutes after sunrise". */
export function ishraqRuleLabel(rule: IshraqRule, t: TFunction): string {
  const minutes = ISHRAQ_MINUTES[rule];
  return minutes != null
    ? t('settings.ishraqRule_minutes', { minutes })
    : t('settings.ishraqRule_altitude5');
}

/** Whose reading it is — the line under each choice. */
const ISHRAQ_SOURCE: Record<IshraqRule, TextKey> = {
  altitude5: 'settings.ishraqRule_altitude5Source',
  minutes20: 'settings.ishraqRule_minutes20Source',
  minutes15: 'settings.ishraqRule_minutes15Source',
};

export function ExtraTimesSettingsScreen() {
  const { t } = useTranslation();
  const { slice: settings, update: updateSettings } = useNotificationsSettings();
  const [ishraqSheet, setIshraqSheet] = useState(false);

  return (
    <SettingsPage>
      {/* No heading: the page is already called Additional times. */}
      <SettingsGroup
        footer={t(
          'settings.additionalTimesFooter',
          'These appear in the prayer table, the widget and the Live Activity as well as in notifications, and they use the default sound rather than the adhan.',
        )}>
        <SettingsToggleRow
          title={t('settings.sunriseTime')}
          help={t('settings.sunriseTimeHelp')}
          value={settings.sunriseEnabled}
          onValueChange={v => updateSettings({ sunriseEnabled: v })}
        />
        {/* Ishrāq (issue #157), under Sunrise because that is where it
            falls. The sources do not agree on its clock time, so the row
            beneath says whose reading is followed and lets the reader
            change it — shown only while the time itself is on. */}
        <SettingsToggleRow
          title={t('settings.ishraq')}
          help={t('settings.ishraqHelp')}
          value={settings.ishraqEnabled}
          onValueChange={v => updateSettings({ ishraqEnabled: v })}
        />
        {settings.ishraqEnabled ? (
          <SettingsLinkRow
            testID="ishraq-rule"
            title={t('settings.ishraqRule')}
            value={ishraqRuleLabel(settings.ishraqRule, t)}
            help={t(ISHRAQ_SOURCE[settings.ishraqRule])}
            onPress={() => setIshraqSheet(true)}
          />
        ) : null}
        <SettingsToggleRow
          title={t('settings.islamicMidnight')}
          help={t('settings.islamicMidnightHelp')}
          value={settings.islamicMidnightEnabled}
          onValueChange={v => updateSettings({ islamicMidnightEnabled: v })}
        />
        {/* First third of the night (issue #14) — the other end of the
            same arithmetic as the last third, and the one a reader looks
            at while the evening is still in front of them: in the Mālikī
            reckoning Ishāʾ leaves its preferred window when it closes.
            It is listed before the last third for that reason. */}
        <SettingsToggleRow
          title={t('settings.firstThird')}
          help={t('settings.firstThirdHelp')}
          value={settings.firstThirdEnabled}
          onValueChange={v => updateSettings({ firstThirdEnabled: v })}
        />
        <SettingsToggleRow
          title={t('settings.lastThird')}
          help={t('settings.lastThirdHelp')}
          value={settings.lastThirdEnabled}
          onValueChange={v => updateSettings({ lastThirdEnabled: v })}
        />
      </SettingsGroup>
      <ChoiceSheet
        visible={ishraqSheet}
        title={t('settings.ishraqRule')}
        choices={ISHRAQ_RULES.map(rule => ({
          id: rule,
          title: ishraqRuleLabel(rule, t),
          subtitle: t(ISHRAQ_SOURCE[rule]),
          onPress: () => updateSettings({ ishraqRule: rule }),
        }))}
        note={t('settings.ishraqRuleNote')}
        onClose={() => setIshraqSheet(false)}
      />
    </SettingsPage>
  );
}
