/**
 * What else the Qur'an tab does, as one row of doors: the khatmah, hifz,
 * reciting aloud, the tajwīd colours and the other readings.
 *
 * Two of them were cards that went once begun, two were in the ⋯ sheet, and
 * reciting aloud was a microphone in the reader's header that nobody had
 * been told about. The row is always the same and always whole on the
 * screen: nothing to swipe to, nothing that has moved.
 *
 * Starting a khatmah is a sheet over the tab (`StartKhatmahSheet`); it is
 * here too that mihrab://khatmah arrives. With one running, its row is above
 * (`TodayCard`), and the door leads to its plan.
 */
// hover-ok: doors, as the cards they stand among.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { IS_WEB_APP } from '../../config/webApp';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useFontScale } from '../../hooks/useFontScale';
import type { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { MicIcon, RiwayahIcon } from '../../quran/audio/PlaybackIcons';
import { activeKhatmah } from '../../quran/khatmahProgress';
import { useQuranState } from '../../quran/quranState';
import { askToRecite } from '../../quran/recite/reciteAsk';
import { useReciteAvailable } from '../../quran/recite/useReviewRecite';
import { cardEdgeStyle } from '../../theme/chrome';
import { HifzIcon, QuranBookIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { AppearanceIcon } from '../settings/SettingsSectionIcons';
import { StartKhatmahSheet } from './StartKhatmahSheet';

/** A door's least width, dp: at a large text size they go on to a second line. */
const DOOR_MIN = 62;

export function QuranDoors({ onRecite }: { onRecite: () => void }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const running = activeKhatmah(useQuranState()) != null;
  const canRecite = useReciteAvailable();
  const scale = useFontScale();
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

  const ink = String(palette.accentSolid);
  const door = (id: string, icon: ReactNode, name: string, says: string, onPress: () => void) => (
    <Pressable
      key={id}
      testID={`quran-door-${id}`}
      accessibilityRole="button"
      accessibilityLabel={`${name} — ${says}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.door,
        { width: DOOR_MIN * Math.max(1, scale), backgroundColor: palette.card, ...cardEdgeStyle(palette) },
        pressed && styles.pressed,
      ]}>
      {icon}
      <Text style={[styles.name, { color: palette.text }]} numberOfLines={2}>
        {name}
      </Text>
    </Pressable>
  );
  return (
    <>
      <View style={styles.row} testID="quran-doors">
        {door(
          'khatmah',
          <QuranBookIcon color={ink} size={22} />,
          t('quran.khatmah', 'Khatmah'),
          running ? t('quran.khatmahBookmarksBlurb') : t('home.startKhatmahHint', 'The whole Qurʼan, at your pace'),
          () => (running ? navigation.navigate('SettingsQuranKhatmah') : setStarting(true)),
        )}
        {door('hifz', <HifzIcon color={ink} size={22} />, t('hifz.title', 'Hifz'), t('find.hifz'), () => navigation.navigate('Hifz'))}
        {canRecite
          ? door('recite', <MicIcon color={ink} size={22} />, t('quran.doorRecite', 'Recite'), t('recite.firstTitle'), () => {
              askToRecite();
              onRecite();
            })
          : null}
        {door('tajweed', <AppearanceIcon color={ink} size={22} />, t('tajweed.sheetSection', 'Tajweed'), t('tajweed.settingsBlurb'), () =>
          navigation.navigate('QuranTajweed'),
        )}
        {IS_WEB_APP
          ? null
          : door('riwayat', <RiwayahIcon color={ink} size={22} />, t('quran.doorRiwayat', 'Riwayat'), t('find.riwayat'), () => navigation.navigate('SettingsQuran'))}
      </View>
      {/* Mounted only while it is open: it seeds its days as it mounts. */}
      {starting && !running ? <StartKhatmahSheet onClose={() => setStarting(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  door: {
    // With a width, not flex: 1 — at none, Yoga counts one line for the row and
    // the doors that wrap lie over what is under it.
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 64,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: 2,
    borderRadius: RADIUS.md,
  },
  name: { fontSize: TYPE.label.fontSize, fontWeight: '500', textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
