/**
 * How a group of duas is read, in one sheet: what each card shows, whether the
 * counter goes on by itself, the reminder for this group's time of day, and
 * its order. They were four rows of controls over the first dua.
 */
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui';
import { usePrayerSettingsOrDefaults } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ResponsiveModal } from '../../responsive/ResponsiveModal';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { SettingsGroup, SettingsLinkRow, SettingsToggleRow } from '../settings/SettingsGroup';
import { DuaReminderRow, hasDuaReminder } from './DuaReminderRow';

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  group: string;
  /** An Arabic reader has no use of the pronunciation or the English. */
  aids: boolean;
  /** Absent where there is nothing to put in order. */
  onOrder?: () => void;
};

export function DuaOptionsSheet({ visible, onClose, title, group, aids, onOrder }: Props) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings, updateSettings } = usePrayerSettingsOrDefaults();
  return (
    <ResponsiveModal visible={visible} onClose={onClose} maxHeightRatio={0.88} closeLabel={t('common.close', 'Close')}>
      <View style={styles.sheet}>
        <Text accessibilityRole="header" style={[typeStyle('title3'), { color: palette.text }]}>
          {title}
        </Text>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
          <SettingsGroup>
            <SettingsToggleRow
              title={t('duas.oneAtATime')}
              value={settings.duaOneAtATime}
              onValueChange={v => updateSettings({ duaOneAtATime: v })}
              testID="duas-one-toggle"
            />
            {settings.duaOneAtATime ? (
              <SettingsToggleRow
                title={t('duas.autoNext')}
                help={t('duas.autoNextHelp')}
                value={settings.duaAutoNext}
                onValueChange={v => updateSettings({ duaAutoNext: v })}
                testID="duas-auto-next"
              />
            ) : null}
            {onOrder ? (
              <SettingsLinkRow
                title={t('duas.changeOrder')}
                onPress={() => {
                  onClose();
                  onOrder();
                }}
                testID="duas-change-order"
              />
            ) : null}
          </SettingsGroup>
          <SettingsGroup title={t('duas.showOnEvery')}>
            {aids ? (
              <SettingsToggleRow
                title={t('duas.pronunciation', 'Pronunciation')}
                value={settings.duaShowPronunciation}
                onValueChange={v => updateSettings({ duaShowPronunciation: v })}
                testID="duas-show-say"
              />
            ) : null}
            {aids ? (
              <SettingsToggleRow
                title={t('quran.viewToggleTranslation', 'Translation')}
                value={settings.duaShowTranslation}
                onValueChange={v => updateSettings({ duaShowTranslation: v })}
                testID="duas-show-mean"
              />
            ) : null}
            <SettingsToggleRow
              title={t('nav.hadith')}
              value={settings.duaShowHadith}
              onValueChange={v => updateSettings({ duaShowHadith: v })}
              testID="duas-show-hadith"
            />
            <SettingsToggleRow
              title={t('duas.hideButtons')}
              value={settings.duaHideButtons}
              onValueChange={v => updateSettings({ duaHideButtons: v })}
              testID="duas-hide-buttons"
            />
          </SettingsGroup>
          {hasDuaReminder(group) ? (
            <SettingsGroup>
              <DuaReminderRow kind={group} />
            </SettingsGroup>
          ) : null}
        </ScrollView>
        <Button label={t('common.done')} onPress={onClose} />
      </View>
    </ResponsiveModal>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: SPACING.md, flexShrink: 1 },
  // The scroll bar stands in the sheet's own margin, clear of the cards.
  scroll: { flexGrow: 0, flexShrink: 1, marginEnd: -SPACING.md },
  body: { paddingEnd: SPACING.md },
});
