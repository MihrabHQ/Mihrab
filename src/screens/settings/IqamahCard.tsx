// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import {
  IQAMAH_ALERT_LEADS,
  IQAMAH_KEYS,
  IQAMAH_MAX_MINUTES,
  clampIqamahMinutes,
  type IqamahKey,
} from '../../prayer/iqamah';
import { tabularNumeralStyle } from '../../theme/textScale';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import {
  SettingsBlock,
  SettingsGroup,
  SettingsToggleRow,
} from './SettingsGroup';
import { sharedSettingsStyles as s } from './sharedStyles';

/**
 * Settings → Notifications → Iqamah (issue #149).
 *
 * One switch, off by default, and under it only what the switch makes
 * meaningful: the minutes each prayer's iqamah comes after its adhan — the
 * reader's own, for the mosque they pray at — and whether to be told.
 *
 * The minutes move by one on a tap and by five on a hold: mosques keep
 * round numbers mostly, and not always. 0 reads "Off": that prayer has no
 * iqamah here, which is how one prayer is left out without five switches.
 */
function IqamahCardImpl() {
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('iqamahMinutes', 'iqamahEnabled', 'iqamahAlertsEnabled', 'iqamahAlertLeadMinutes');
  const { palette } = useAppPalette();
  const minutes = settings.iqamahMinutes;

  const step = (key: IqamahKey, by: number) => {
    const next = clampIqamahMinutes(minutes[key] + by, minutes[key]);
    if (next !== minutes[key])
      updateSettings({ iqamahMinutes: { ...minutes, [key]: next } });
  };

  const button = (key: IqamahKey, by: 1 | -1, disabled: boolean) => {
    const prayer = t(`prayer.${key}`);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(by > 0 ? 'iqamah.more' : 'iqamah.fewer', {
          prayer,
        })}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={6}
        onPress={() => step(key, by)}
        onLongPress={() => step(key, by * 5)}
        delayLongPress={350}
        testID={`iqamah-${key}-${by > 0 ? 'more' : 'fewer'}`}
        style={({ pressed }) => [
          styles.stepButton,
          {
            borderColor: palette.border,
            backgroundColor: pressed ? palette.controlBg : 'transparent',
          },
          disabled && styles.disabled,
        ]}
      >
        <Text style={[styles.stepGlyph, { color: palette.accentSolid }]}>
          {by > 0 ? '+' : '−'}
        </Text>
      </Pressable>
    );
  };

  return (
    <SettingsGroup title={t('iqamah.title', 'Iqamah')}>
      <SettingsToggleRow
        title={t('iqamah.enable', 'Iqamah countdown')}
        help={t('iqamah.enableHelp')}
        value={settings.iqamahEnabled}
        onValueChange={v => updateSettings({ iqamahEnabled: v })}
        testID="settings-iqamah"
      />
      {settings.iqamahEnabled ? (
        <SettingsBlock>
          <View style={[styles.block, { borderTopColor: palette.border }]}>
            <Text style={[s.label, { color: palette.muted }]}>
              {t('iqamah.minutesLabel', 'Minutes after the adhan')}
            </Text>
            {IQAMAH_KEYS.map(key => (
              <View key={key} style={styles.minutesRow}>
                <Text
                  style={[styles.prayer, { color: palette.text }]}
                  numberOfLines={1}
                >
                  {t(`prayer.${key}`)}
                </Text>
                {button(key, -1, minutes[key] <= 0)}
                <Text
                  style={[
                    styles.value,
                    tabularNumeralStyle,
                    { color: palette.text },
                  ]}
                  numberOfLines={1}
                  testID={`iqamah-${key}-value`}
                >
                  {minutes[key] > 0
                    ? t('iqamah.minutesValue', { count: minutes[key] })
                    : t('iqamah.off', 'Off')}
                </Text>
                {button(key, 1, minutes[key] >= IQAMAH_MAX_MINUTES)}
              </View>
            ))}
          </View>
        </SettingsBlock>
      ) : null}
      {settings.iqamahEnabled ? (
        <SettingsToggleRow
          title={t('iqamah.alert', 'Notify me of the iqamah')}
          help={t('iqamah.alertHelp')}
          value={settings.iqamahAlertsEnabled}
          onValueChange={v => updateSettings({ iqamahAlertsEnabled: v })}
          testID="settings-iqamah-alerts"
        />
      ) : null}
      {settings.iqamahEnabled && settings.iqamahAlertsEnabled ? (
        <SettingsBlock>
          <View style={styles.block}>
            <Text style={[s.label, { color: palette.muted }]}>
              {t('settings.malikiAlertsLead', 'How much warning')}
            </Text>
            <View style={styles.chipRow} accessibilityRole="radiogroup">
              {IQAMAH_ALERT_LEADS.map(lead => {
                const on = settings.iqamahAlertLeadMinutes === lead;
                const label =
                  lead === 0
                    ? t('iqamah.atIqamah', 'At the iqamah')
                    : t('iqamah.minutesValue', { count: lead });
                return (
                  <Pressable
                    key={lead}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: on }}
                    onPress={() =>
                      updateSettings({ iqamahAlertLeadMinutes: lead })
                    }
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? palette.accentBg : 'transparent',
                        borderColor: on ? palette.accentSolid : palette.border,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.chipLabel,
                        { color: on ? palette.accentSolid : palette.muted },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </SettingsBlock>
      ) : null}
    </SettingsGroup>
  );
}

export const IqamahCard = memo(IqamahCardImpl);

const styles = StyleSheet.create({
  block: { gap: SPACING.md },
  minutesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 44,
  },
  prayer: { flex: 1, fontSize: TYPE.callout.fontSize },
  value: { minWidth: 72, textAlign: 'center', fontSize: TYPE.callout.fontSize },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: { fontSize: TYPE.title3.fontSize, fontWeight: '400' },
  disabled: { opacity: 0.35 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
});
