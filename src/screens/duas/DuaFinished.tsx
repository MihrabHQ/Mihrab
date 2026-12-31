/**
 * A group read to its end. It says so, says where that was written down, and
 * offers the one thing that helps tomorrow: the reminder for this time of day,
 * where there is one and it is off.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui';
import { usePrayerSettingsOrDefaults } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { CheckIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { SettingsGroup } from '../settings/SettingsGroup';
import { DuaReminderRow, hasDuaReminder } from './DuaReminderRow';

type Props = {
  group: string;
  title: string;
  /** Counted among today's dhikr. */
  recorded: boolean;
  /** Absent beside the groups, which are there to be chosen from. */
  onClose?: () => void;
  onAgain: () => void;
};

export function DuaFinished({ group, title, recorded, onClose, onAgain }: Props) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings } = usePrayerSettingsOrDefaults();
  // As it stood when the page opened: turned on here, the switch stays to be seen on.
  const [offer] = useState(
    () => hasDuaReminder(group) && !(group === 'morning' ? settings.morningDuaReminderEnabled : settings.eveningDuaReminderEnabled),
  );
  return (
    <View style={styles.page} testID="duas-finished">
      <View style={[styles.mark, { backgroundColor: palette.accentBg }]}>
        <CheckIcon size={36} color={palette.accentSolid} />
      </View>
      <View style={styles.words} accessible accessibilityLiveRegion="polite">
        <Text style={[typeStyle('title2'), styles.centre, { color: palette.text }]}>{title}</Text>
        <Text style={[typeStyle('body'), styles.centre, { color: palette.muted }]}>{t('duas.finished')}</Text>
        {recorded ? (
          <Text style={[typeStyle('footnote'), styles.centre, { color: palette.muted }]}>{t('duas.finishedCounted')}</Text>
        ) : null}
      </View>
      {offer && hasDuaReminder(group) ? (
        <SettingsGroup>
          <DuaReminderRow kind={group} />
        </SettingsGroup>
      ) : null}
      {onClose ? <Button label={t('duas.allCategories', 'All duas')} onPress={onClose} /> : null}
      <Button variant={onClose ? 'tertiary' : 'secondary'} label={t('duas.again')} onPress={onAgain} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: SPACING.lg, paddingTop: SPACING.xl },
  mark: { alignSelf: 'center', width: 80, height: 80, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  words: { gap: SPACING.xs },
  centre: { textAlign: 'center' },
});
