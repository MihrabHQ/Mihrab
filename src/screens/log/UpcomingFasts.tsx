/** The sunnah fasts ahead, as a list: on the Fasting page, and beside the Log's day on a wide one. */
import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Group, Row } from '../../components/ui';
import { getUpcomingFastingEvents } from '../../hijri/upcomingEvents';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useRenderClock } from '../../hooks/useRenderClock';
import { formatCivilDay } from '../../ramadan/formatDay';
import type { RootStackParamList } from '../../navigation/types';
import { dayKey as civilDayKey } from '../../practice/practiceStore';
import { tabularNumeralStyle } from '../../theme/textScale';
import { typeStyle } from '../../theme/typography';
import { SPACING } from '../../theme/tokens';

export const UpcomingFasts = memo(function UpcomingFasts() {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const clock = useRenderClock();
  const events = useMemo(() => getUpcomingFastingEvents(new Date(clock)).slice(0, 4), [clock]);
  if (events.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[typeStyle('label'), { color: palette.muted }]}>
        {t('fasting.upcomingLabel', 'Upcoming fasting Sunnahs')}
      </Text>
      <Group>
        {events.map(({ event, daysAway, gregorianDate }) => (
          <Row
            key={`${event.id}-${civilDayKey(gregorianDate)}`}
            title={t(`events.${event.id}`, event.englishLabel)}
            subtitle={formatCivilDay(civilDayKey(gregorianDate), i18n.language)}
            onPress={() => navigation.navigate('Fasting')}
            trailing={
              <Text style={[typeStyle('footnote'), tabularNumeralStyle, { color: palette.muted }]}>
                {daysAway === 0 ? t('common.today', 'Today') : t('fasting.daysAway', { count: daysAway, defaultValue: 'in {{count}}d' })}
              </Text>
            }
          />
        ))}
      </Group>
    </View>
  );
});

const styles = StyleSheet.create({ wrap: { gap: SPACING.sm, marginTop: SPACING.xl } });
