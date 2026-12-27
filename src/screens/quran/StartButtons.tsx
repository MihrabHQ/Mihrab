/**
 * What has not been begun: a khatmah, and hifz. Two small buttons under the
 * day's own rows, one of them once the other runs, none when both do.
 *
 * Starting a khatmah is a sheet over the tab (`StartKhatmahSheet`); it is
 * here too that mihrab://khatmah arrives.
 */
// hover-ok: a card-sized pressable, as the cards it sits among.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { HIFZ_COLOR } from '../../quran/hifz';
import { activeKhatmah } from '../../quran/khatmahProgress';
import { useQuranHifz, useQuranState } from '../../quran/quranState';
import { HifzIcon, QuranBookIcon } from '../../theme/icons';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { StartKhatmahSheet } from './StartKhatmahSheet';

function Start({ icon, title, label, onPress }: { icon: ReactNode; title: string; label: string; onPress: () => void }) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
        pressed && styles.pressed,
      ]}>
      {icon}
      <Text style={[styles.label, { color: palette.text }]} numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}

export function StartButtons() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const running = activeKhatmah(useQuranState()) != null;
  const holds = (useQuranHifz()?.portions.length ?? 0) > 0;
  const [starting, setStarting] = useState(false);
  // mihrab://khatmah: once, and the ask is taken off the route, so that the
  // same link opens it again. Over a running plan there is nothing to start,
  // nor is the sheet kept waiting for that plan to end.
  const asked = useRoute<RouteProp<MainTabParamList, 'QuranTab'>>().params?.khatmah === 'start';
  useEffect(() => {
    if (!asked) return;
    setStarting(!running);
    (navigation as unknown as { setParams: (p: MainTabParamList['QuranTab']) => void }).setParams({ khatmah: undefined });
  }, [asked, navigation, running]);
  // A plan that came by sync while the sheet was open.
  useEffect(() => {
    if (running) setStarting(false);
  }, [running]);

  if (running && holds) return null;
  const khatmah = t('quran.startKhatmah', 'Start a khatmah');
  const hifz = t('hifz.start', 'Start hifz');
  return (
    <View style={styles.pair}>
      {running ? null : (
        <Start
          icon={<QuranBookIcon color={palette.accentSolid} size={18} />}
          title={khatmah}
          label={khatmah}
          onPress={() => setStarting(true)}
        />
      )}
      {holds ? null : (
        <Start
          icon={<HifzIcon color={HIFZ_COLOR} size={18} />}
          title={hifz}
          label={`${hifz} — ${t('hifz.doorSub', 'What you know by heart')}`}
          onPress={() => navigation.navigate('Hifz')}
        />
      )}
      {/* Alone, it keeps its half: a button, not a card. */}
      {running || holds ? <View style={styles.half} /> : null}
      {/* Mounted only while it is open: it seeds its days as it mounts. */}
      {starting && !running ? <StartKhatmahSheet onClose={() => setStarting(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: SPACING.md },
  half: { flex: 1 },
  button: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  label: { flex: 1, minWidth: 0, fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  pressed: { opacity: 0.6 },
});
